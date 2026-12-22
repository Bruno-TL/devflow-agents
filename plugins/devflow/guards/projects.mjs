const VIAS = new Set([
    'docker',
    'url',
    'ngrok',
    'outro'
]);
const MODES = new Set([
    'dev',
    'po',
    'qa'
]);
const isObj = (v)=>!!v && typeof v === 'object' && !Array.isArray(v);
const isStr = (v)=>typeof v === 'string';
const ENVS = new Set([
    'production',
    'staging',
    'homolog'
]);
const DOCS = new Set([
    'system-design',
    'architecture',
    'design-system',
    'database',
    'api-integration',
    'infrastructure'
]);
// Relativo à raiz do projeto: sem barra invertida, unidade do Windows, "." ou "..".
const relPath = (v)=>isStr(v) && !/\\|^[A-Za-z]:/.test(v) && v.split('/').every((s)=>s !== '' && s !== '.' && s !== '..');
const strMap = (v, ok)=>isObj(v) && Object.values(v).every((x)=>isStr(x) && ok(x));
const validDocs = (d)=>isObj(d) && (d.dir === undefined || relPath(d.dir)) && (d.files === undefined || strMap(d.files, relPath) && Object.keys(d.files).every((k)=>DOCS.has(k)));
function validQa(q) {
    return isObj(q) && (q.systemDesignRepo === undefined || isStr(q.systemDesignRepo)) && (q.jira === undefined || isObj(q.jira)) && (q.cypress === undefined || strMap(q.cypress, (s)=>s.startsWith('/'))) && (q.postman === undefined || strMap(q.postman, (s)=>s.startsWith('/'))) && (q.envs === undefined || isObj(q.envs) && Object.values(q.envs).every((e)=>isObj(e) && Object.keys(e).every((k)=>ENVS.has(k)) && strMap(e, (s)=>/^https?:\/\//.test(s))));
}
const hostOf = (u)=>(/^https?:\/\/([^/:?#]+)/i.exec(u)?.[1] ?? '').toLowerCase();
export function qaTargets(cfg) {
    const out = {
        prodHosts: [],
        safeHosts: [],
        testRoots: []
    };
    const q = cfg?.qa;
    for (const e of Object.values(q?.envs ?? {})){
        if (e.production) out.prodHosts.push(hostOf(e.production).replace(/^www\./, ''));
        for (const k of [
            'staging',
            'homolog'
        ])if (e[k]) out.safeHosts.push(hostOf(e[k]));
    }
    for (const r of [
        ...Object.values(q?.cypress ?? {}),
        ...Object.values(q?.postman ?? {})
    ])out.testRoots.push(r.replace(/\/+$/, ''));
    return out;
}
export function parseConfig(text) {
    let raw;
    try {
        raw = JSON.parse(text);
    } catch  {
        return null;
    }
    if (!raw || raw.version !== 1 || !Array.isArray(raw.projects)) return null;
    const seen = new Set();
    const projects = [];
    for (const p of raw.projects){
        if (!p || !isStr(p.name) || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(p.name) || seen.has(p.name)) return null;
        if (!isStr(p.path) || !p.path.startsWith('/')) return null;
        if (p.stack !== undefined && !isStr(p.stack)) return null;
        if (p.claudeMd !== undefined && typeof p.claudeMd !== 'boolean') return null;
        if (p.docsInProject !== undefined && typeof p.docsInProject !== 'boolean') return null;
        if (p.docs !== undefined && !validDocs(p.docs)) return null;
        seen.add(p.name);
        projects.push({
            ...p,
            path: p.path.length > 1 ? p.path.replace(/\/+$/, '') : p.path
        });
    }
    const links = raw.links ?? [];
    if (!Array.isArray(links)) return null;
    for (const l of links){
        if (!l || !isStr(l.from) || !isStr(l.to) || !isStr(l.detail) || !VIAS.has(l.via)) return null;
    }
    const mode = raw.mode ?? 'dev';
    if (!MODES.has(mode)) return null;
    if (raw.po !== undefined && (!isObj(raw.po) || raw.po.systemDesignRepo !== undefined && !isStr(raw.po.systemDesignRepo) || raw.po.jira !== undefined && !isObj(raw.po.jira) || raw.po.branches !== undefined && !isObj(raw.po.branches))) return null;
    if (raw.qa !== undefined && !validQa(raw.qa)) return null;
    if (raw.connectors !== undefined && !isObj(raw.connectors) || raw.destinations !== undefined && !isObj(raw.destinations)) return null;
    const configured = raw.configured ?? (projects.length > 0 && !raw.po && !raw.qa ? [
        'dev'
    ] : []);
    if (!Array.isArray(configured) || !configured.every((m)=>MODES.has(m))) return null;
    return {
        version: 1,
        projects,
        links,
        mode,
        configured,
        ...raw.po ? {
            po: raw.po
        } : {},
        ...raw.qa ? {
            qa: raw.qa
        } : {},
        ...raw.connectors ? {
            connectors: raw.connectors
        } : {},
        ...raw.destinations ? {
            destinations: raw.destinations
        } : {}
    };
}
const inside = (dir, path)=>dir === path || dir.startsWith(path + '/');
export function resolveProjects(cfg, dir, home) {
    const own = cfg.projects.filter((p)=>inside(dir, p.path)).sort((a, b)=>b.path.length - a.path.length)[0];
    if (own) return {
        kind: 'active',
        projects: [
            own
        ]
    };
    if (dir === home) return {
        kind: 'home'
    };
    const below = cfg.projects.filter((p)=>p.path.startsWith(dir.replace(/\/+$/, '') + '/'));
    return below.length ? {
        kind: 'active',
        projects: below
    } : {
        kind: 'none'
    };
}
export function linkedOf(cfg, active) {
    const on = new Set(active.map((p)=>p.name));
    const out = [];
    for (const link of cfg.links){
        const other = on.has(link.from) ? link.to : on.has(link.to) ? link.from : null;
        const project = other && !on.has(other) ? cfg.projects.find((p)=>p.name === other) : undefined;
        if (project && !out.some((o)=>o.project.name === project.name)) out.push({
            project,
            link
        });
    }
    return out;
}
export const projectDocs = (cfg)=>(cfg?.projects ?? []).map((p)=>`${p.path}/${p.docs?.dir ?? 'docs'}/superpowers`);
