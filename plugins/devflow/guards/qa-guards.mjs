import { isTrackerCreate, sendReason } from './connectors.mjs';
import { normalize, poBash, poMcp, poWrite } from './po-guards.mjs';
const deny = (what)=>({
        decision: 'deny',
        reason: `devflow (QA): ${what} bloqueado no modo QA.`
    });
const ask = (what)=>({
        decision: 'ask',
        reason: `devflow (QA): ${what}. Confirme.`
    });
const relabel = (v)=>v && {
        ...v,
        reason: v.reason.replace('devflow (PO)', 'devflow (QA)').replace('modo PO', 'modo QA')
    };
const esc = (s)=>s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const hasHosts = (hosts)=>hosts.some(Boolean);
export function hitsProd(text, prodHosts) {
    return prodHosts.some((h)=>h && new RegExp(`(?<![a-z0-9.-])(www\\.)?${esc(h)}(?![a-z0-9-]|\\.[a-z0-9])`, 'i').test(text));
}
const DB = [
    /(^|[\s;&|(`'"/<>])(mysql|mysqldump|mysqladmin|mysqlimport|mariadb|mycli|psql|pgcli|pg_dump|pg_dumpall|pg_restore|mongo|mongosh|mongodump|mongorestore|mongoexport|mongoimport|redis-cli|sqlite3)(?=$|[\s;&|)`'"<>])/,
    /\bmagerun2?(\.phar)?\s+db:/,
    /\bartisan\s+(tinker|db|db:\S+|migrate\S*)(?=$|[\s;&|)`'"])/,
    /\bmagento\s+(db:\S+|setup:(db\S*|upgrade|install))(?=$|[\s;&|)`'"])/
];
const SCRIPT = /\b(npm|pnpm|yarn|bun)\s+((run(-script)?\s+)?\S*(cy|e2e|newman)|(run\s+)?(test|t)(?=$|[\s;&|)`'"]))/i;
const isNewman = (cmd)=>/\bnewman\s+run\b/.test(cmd) || SCRIPT.test(cmd) && /newman/i.test(cmd);
export const isTestRun = (cmd)=>SCRIPT.test(cmd) || isNewman(cmd) || /\bcypress(@\S+)?\s+(run|open)\b/.test(cmd);
export function qaBash(cmd, cwd, home, paths, t) {
    if (hitsProd(cmd, t.prodHosts)) return deny('comando contra host de Production');
    if (DB.some((r)=>r.test(cmd))) return deny('acesso a banco de dados');
    const base = relabel(poBash(cmd, cwd, home, paths, t.testRoots));
    if (base?.decision === 'deny') return base;
    const newman = isNewman(cmd);
    if (isTestRun(cmd)) {
        const safe = hasHosts(t.prodHosts) && (hitsProd(cmd, t.safeHosts) || newman && /(^|\s)(-e|--environment)(\s+|=)\S*(staging|homolog)/i.test(cmd));
        if (!safe) return ask('teste sem alvo explícito de staging/homolog (ou Production não configurado)');
    }
    return base;
}
export function qaWrite(path, home, t, content = '') {
    const v = relabel(poWrite(path, home, [
        `${home}/docs/qa`,
        ...t.testRoots
    ]));
    if (v || !hitsProd(content, t.prodHosts)) return v;
    const p = normalize(path, home);
    const test = t.testRoots.some((r)=>r && (p + '/').startsWith(normalize(r, home) + '/'));
    return test ? deny('URL de Production em arquivo de teste') : null;
}
export function qaTool(tool, input, t) {
    const web = tool === 'WebFetch' || tool.startsWith('mcp__claude-in-chrome__');
    if (!web && (!tool.startsWith('mcp__') || /atlassian|jira|confluence/i.test(tool) || sendReason(tool) || isTrackerCreate(tool))) return null;
    if (web && !hasHosts(t.prodHosts)) return ask('Production não configurado no devflow; confira se o alvo não é Production');
    return hitsProd(JSON.stringify(input ?? ''), t.prodHosts) ? deny('acessar host de Production') : null;
}
const DB_NAME = /mysql|mariadb|postgres|pgsql|sqlite|mongo|redis|database|supabase|neon/i;
const DB_ACTION = /(^|_)(db|sql)(_|$)|execute_?sql|run_?query|query$|_tables?$|migration/i;
export function qaMcp(tool) {
    const [server = '', action = ''] = tool.replace(/^mcp__/, '').split('__');
    if (server === 'computer-use') return deny('computer-use');
    if (DB_NAME.test(server) || /sql/i.test(server) || DB_NAME.test(action) || DB_ACTION.test(action)) return deny(`${tool} (banco de dados)`);
    return relabel(poMcp(tool));
}
