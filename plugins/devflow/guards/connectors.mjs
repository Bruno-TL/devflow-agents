const action = (tool)=>tool.startsWith('mcp__') ? tool.split('__')[2] ?? '' : '';
const SEND = /(^|_)(send|post|schedule)_?(message|msg|dm|email|mail|draft)s?$|^chat_?post_?message$|^reply_?(to_)?(email|thread|message)$|^create_(update|updates|notification)$|add\w*comment/i;
export function sendReason(tool) {
    return SEND.test(action(tool)) ? `devflow: ${tool} envia para fora (mensagem, e-mail, update ou comentário). Confira destino, conta e conteúdo e confirme.` : null;
}
const MONDAY_WRITE = /^(change_item_column_values|change_\w+_value|update_(items|column|group|view|view_table|form|folder|workspace|doc)|move_object)$/;
export const mondayWrite = (tool)=>MONDAY_WRITE.test(action(tool));
export const isTrackerCreate = (tool)=>/^mcp__.*(atlassian.*create.*issue|createJiraIssue|jira_create_issue)/i.test(tool) || /^create_items?$/.test(action(tool));
export const outbound = (tool)=>sendReason(tool) !== null || isTrackerCreate(tool) || /upload/i.test(action(tool));
export function sendRule(cfg) {
    if (!cfg.connectors) return [];
    return cfg.projects.filter((p)=>!cfg.destinations?.[p.name]).map((p)=>p.path);
}
export function sendBlocked(cwd, paths, noSend) {
    const own = paths.filter((p)=>cwd === p || cwd.startsWith(p + '/')).sort((a, b)=>b.length - a.length)[0];
    return own && noSend.includes(own) ? own : null;
}
