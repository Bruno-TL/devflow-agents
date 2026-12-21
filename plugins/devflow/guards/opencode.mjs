import { openCodeAgents, readConfig } from '../skills/devflow/scripts/models.mjs'
import { check } from './check.mjs'

export const DevFlow = async ({ directory }) => ({
  config: async config => {
    const agents = openCodeAgents(readConfig())
    config.agent ??= {}
    for (const [name,agent] of Object.entries(agents)) {
      if (Object.hasOwn(config.agent,name)) throw Error('DevFlow: agente já definido: '+name)
      config.agent[name] = agent
    }
  },
  'tool.execute.before': async ({ tool }, { args }) => {
    const reason = check(tool,args,directory)
    if (reason) throw new Error('DevFlow: '+reason)
  }
})
