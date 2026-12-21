import { check } from './check.mjs'

export default {
  id: 'devflow',
  async setup(ctx) {
    const root = ctx.location.directory
    await ctx.tool.hook('execute.before', event => {
      const tool = event.tool === 'patch' ? 'apply_patch' : event.tool
      const reason = check(tool,event.input,root)
      if (reason) throw new Error('DevFlow: '+reason)
    })
  }
}
