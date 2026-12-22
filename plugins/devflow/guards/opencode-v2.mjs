import { setTimeout as sleep } from 'node:timers/promises'
import { decide } from './check.mjs'
import { summary } from './release.mjs'

const WAIT = 10 * 60_000

// Formulário, e não ctx.permission: com --auto o OpenCode aprova permissões sem o usuário ver.
async function released(form,sessionID,reason,text) {
  if (!form?.create || !text || text.length > 4000) return false
  const { id: formID } = await form.create({sessionID,title:'DevFlow: '+reason,fields:[{
    key:'decisao',type:'string',title:'Liberar uma única vez?',description:text,required:true,custom:false,
    options:[{value:'nao',label:'Não liberar'},{value:'liberar',label:'Liberar uma vez'}]
  }]})
  for (const end = Date.now()+WAIT; Date.now() < end; await sleep(200)) {
    const { state } = await form.get({sessionID,formID})
    if (state.status !== 'pending') return state.status === 'answered' && state.answer?.decisao === 'liberar'
  }
  await form.cancel({sessionID,formID})
  return false
}

export default {
  id: 'devflow',
  async setup(ctx) {
    const root = ctx.location.directory
    await ctx.tool.hook('execute.before', async event => {
      const tool = event.tool === 'patch' ? 'apply_patch' : event.tool
      const v = decide(tool,event.input,root)
      if (!v || v.ask && await released(ctx.session?.form,event.sessionID,v.reason,summary(tool,event.input))) return
      throw new Error('DevFlow: '+v.reason+(v.ask ? ' O usuário não liberou. Não tente de outra forma; se precisar, peça a ele para rodar.' : ''))
    })
  }
}
