import { check } from './check.mjs'

export const DevFlow = async ({ directory }) => ({
  'tool.execute.before': async ({ tool }, { args }) => {
    const reason = check(tool,args,directory)
    if (reason) throw new Error('DevFlow: '+reason)
  }
})
