// Acesso remoto por SSH (staging/homolog/produção) e leitura de chaves da máquina.
const CMD_POS = String.raw`(^|[;&|(\x60"']|\$\()\s*(sudo\s+|exec\s+|xargs\s+(-\S+\s+)*)?`
const SSH_CMD = new RegExp(CMD_POS + String.raw`(ssh|scp|sftp|ssh-add|ssh-copy-id|sshpass|autossh|mosh)(\s|$)`)
const RSYNC_REMOTE = /\brsync\b[^;&|]*(-e\s*['"]?ssh|\s[\w.-]+@?[\w.-]+:)/
const KEY_PATH = /(~|\$HOME|\/home\/[^/\s]+|[A-Za-z]:[\\/]Users[\\/][^\\/]+)?[\\/]?\.ssh([\\/]|\b)|\bid_(rsa|ed25519|ecdsa|dsa)\b|\.pem\b|\.ppk\b/
const DELETE_CMD = [
  new RegExp(CMD_POS + String.raw`(rm|rmdir|unlink|shred|truncate)(\s|$)`),
  /\bfind\b[^;&|]*\s-delete\b/,
  /\bgit\s+(clean|rm|branch\s+-[dD]|branch\s+--delete|push\s+[^;&|]*(--delete|\s:)|stash\s+(drop|clear)|worktree\s+remove|reset\s+--hard)\b/,
  /\bdocker(-compose)?\s+(compose\s+)?(rm|rmi|down\s+[^;&|]*-v|volume\s+(rm|prune)|system\s+prune|image\s+(rm|prune)|container\s+(rm|prune)|network\s+rm)\b/,
  /\b(drop\s+(table|database|schema|index|view)|truncate\s+table|delete\s+from)\b/i,
  /\bartisan\s+(migrate:(fresh|reset|rollback)|db:wipe)\b/,
  /\bredis-cli\b[^;&|]*\b(del|flushall|flushdb|unlink)\b/i,
]
const isDelete = (cmd) => DELETE_CMD.some(r => r.test(cmd))
const MCP_DELETE = /^mcp__.*(^|_)(delete|remove|drop|del|hdel|xdel|srem|zrem|lrem|lpop|rpop|expire|rename)($|_)/i
export { SSH_CMD, RSYNC_REMOTE, KEY_PATH, isDelete, MCP_DELETE }
