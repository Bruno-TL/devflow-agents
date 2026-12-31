import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const origem = fileURLToPath(new URL('../painel',import.meta.url))
const falha = texto => { throw Error(texto) }

// Copia o layout padrão do Herdr e divide a área de trabalho: 4 partes para os terminais, 1 para o painel.
export function comPainel(layout) {
  const novo = structuredClone(layout)
  const pai = (function achar(no) { return no.children?.some(c=>c.id === 'work-body') ? no : (no.children ?? []).map(achar).find(Boolean) })(novo)
  if (!pai) falha('o layout padrão do Herdr mudou e não tem mais a área "work-body". Atualize o DevFlow.')
  const i = pai.children.findIndex(c=>c.id === 'work-body'), corpo = pai.children[i]
  const bloco = (id,weight,content) => ({id,type:'block',size:{weight},background:'canvas',radius:11,content})
  pai.children[i] = {id:'devflow-corpo',type:'column',...corpo.size ? {size:corpo.size} : {},gap:8,children:[{...corpo,size:{weight:4}},
    // A margem vazia no fim só serve para o gap alinhar o mapa com a borda direita dos terminais.
    {id:'devflow-painel',type:'row',size:{weight:1},min:120,gap:8,children:[
      bloco('devflow-pastas',1,{mod:'files',props:{bare:true}}),bloco('devflow-mapa',3,{mod:'devflow-mapa'}),{id:'devflow-margem',type:'row',size:{px:0},children:[]}]}]}
  return {...novo,title:'DevFlow'}
}

function herdr() {
  let {HERDR_APP_HOME:pasta,DEVFLOW_HERDR_APP:app} = process.env
  if ((!pasta || !app) && process.env.WSL_DISTRO_NAME) {
    // O app roda no Windows: as pastas dele são as do usuário de lá.
    const windows = nome => {
      const valor = execFileSync('cmd.exe',['/c',`echo %${nome}%`],{encoding:'utf8',cwd:'/mnt/c',stdio:['ignore','pipe','ignore']}).trim()
      return execFileSync('wslpath',['-u',valor],{encoding:'utf8'}).trim()
    }
    try {
      pasta ??= path.join(windows('USERPROFILE'),'.config/herdr-app')
      app ??= path.join(windows('LOCALAPPDATA'),'Programs/herdr-app/herdr-app.exe')
    } catch { falha('não achei a pasta do usuário do Windows. Indique HERDR_APP_HOME e DEVFLOW_HERDR_APP.') }
  }
  pasta ??= path.join(os.homedir(),'.config/herdr-app')
  app ??= process.platform === 'win32' ? path.join(process.env.LOCALAPPDATA ?? '','Programs/herdr-app/herdr-app.exe') : 'herdr-app'
  if (!fs.existsSync(path.join(pasta,'layouts/main.json'))) falha(`Herdr desktop não encontrado em ${pasta}. Instale e abra uma vez.`)
  return {pasta,app,mod:path.join(pasta,'mods/devflow-mapa'),layout:path.join(pasta,'layouts/devflow.json')}
}

function checar(app) {
  // O check escreve arquivos de apoio na pasta que confere, por isso vai uma cópia.
  const copia = fs.mkdtempSync(path.join(os.tmpdir(),'devflow-mapa-'))
  try {
    fs.cpSync(origem,copia,{recursive:true})
    const alvo = process.platform === 'linux' && app.endsWith('.exe') ? execFileSync('wslpath',['-w',copia],{encoding:'utf8'}).trim() : copia
    execFileSync(app,['check',alvo],{encoding:'utf8',timeout:60_000,stdio:'pipe'})
  } catch (error) {
    falha(error.code === 'ENOENT' ? `programa do Herdr desktop não encontrado: ${app}` : `o Herdr recusou o mapa:\n${error.stdout ?? ''}${error.stderr ?? error.message}`)
  } finally {
    fs.rmSync(copia,{recursive:true,force:true})
  }
}

function verificar() {
  const {pasta,mod,layout} = herdr()
  const igual = nome => { try { return fs.readFileSync(path.join(origem,nome)).equals(fs.readFileSync(path.join(mod,nome))) } catch { return false } }
  return {pasta,painel:!fs.existsSync(mod) ? 'ausente' : fs.readdirSync(origem).every(igual) ? 'atual' : 'desatualizado',layout:fs.existsSync(layout) ? 'presente' : 'ausente'}
}

function instalar() {
  const {pasta,app,mod,layout} = herdr(), existe = fs.existsSync(layout)
  const novo = existe ? null : comPainel(JSON.parse(fs.readFileSync(path.join(pasta,'layouts/main.json'),'utf8')))
  checar(app)
  fs.cpSync(origem,mod,{recursive:true})
  if (!existe) fs.writeFileSync(layout,JSON.stringify(novo,null,2)+'\n',{flag:'wx'})
  return {gravados:existe ? [mod] : [mod,layout],layout:existe ? 'preservado' : 'criado',
    ativar:`"${app}" do layout.switch '{"name":"devflow"}'`,voltar:`"${app}" do layout.switch '{"name":"main"}'`}
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const comando = {verificar,instalar}[process.argv[2]] ?? falha('Uso: node painel.mjs verificar|instalar')
    console.log(JSON.stringify(comando(),null,2))
  } catch (error) {
    console.error('DevFlow: '+error.message)
    process.exitCode = 1
  }
}
