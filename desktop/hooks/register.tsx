import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register, SessionUsage } from 'claude-code'

import type { Bar, Git } from '../types'
import { describe, draw } from './draw'

const EMPTY: Bar = {
  status: 'idle', project: '', git: null, model: '', effort: null, percent: null, tokensIn: null,
  step: null, added: 0, removed: 0, limits: [], usd: null, now: 0,
}
const bar = atom({ plugin: 'ndr-statusline', key: 'bar' } as const, EMPTY)

const set = ($: EngineInterface, part: Partial<Bar>) => update($, bar, b => ({ ...b, ...part }))

const usageOf = (u: Pick<SessionUsage, 'context' | 'rateLimits' | 'cost'>): Partial<Bar> => ({
  percent: u.context.percent ?? null,
  tokensIn: u.context.tokens ?? null,
  usd: u.cost?.usd ?? null,
  limits: u.rateLimits.map(l => ({ kind: l.kind, percent: l.percentUsed, resetsAt: l.resetsAt ? Date.parse(l.resetsAt) : null })),
})

export const parseGit = (out: string): Git | null => {
  const [head, ...files] = out.split(/\r?\n/).filter(l => l !== '')
  if (!head?.startsWith('## ')) return null
  const tracked = files.filter(f => !f.startsWith('??'))
  return {
    branch: head.slice(3).replace(/^No commits yet on /, '').replace(/\.\.\..*$/, ''),
    flags:
      (tracked.some(f => f[0] !== ' ') ? '+' : '') +
      (tracked.some(f => f[1] !== ' ') ? '!' : '') +
      (files.length > tracked.length ? '?' : ''),
  }
}

/** Everything that is polled: folder, git, model, usage and the clock the countdowns run on. */
const refresh = async ($: EngineInterface) => {
  const root = await $.session.root()
  const git = await $.process
    .run(['git', '--no-optional-locks', '-C', root, 'status', '--porcelain=v1', '-b'], { timeoutMs: 5000 })
    .then(r => (r.exitCode === 0 ? parseGit(r.stdout) : null))
    .catch(() => null)
  await set($, {
    project: root.split(/[\\/]/).filter(Boolean).pop() ?? root,
    git,
    model: await $.session.model(),
    now: await $.clock.now(),
    ...usageOf(await $.session.usage()),
  })
}

const count = async ($: EngineInterface, result: unknown) => {
  const r = result as { type?: string; content?: string; structuredPatch?: { lines: string[] }[] } | undefined
  if (!r) return
  const lines = r.type === 'create'
    ? (r.content ?? '').replace(/\n$/, '').split('\n').map(() => '+')
    : (r.structuredPatch ?? []).flatMap(p => p.lines)
  const added = lines.filter(l => l.startsWith('+')).length
  const removed = lines.filter(l => l.startsWith('-')).length
  if (added + removed > 0) await update($, bar, b => ({ ...b, added: b.added + added, removed: b.removed + removed }))
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    const started = await next(e)
    await refresh($)
    $.clock.every(60_000, () => refresh($))
    return started
  })

  on('session.state', async ($, e, next) => {
    await set($, { status: e.status })
    return next(e)
  })

  on('session.measure', async ($, e, next) => {
    await set($, { ...usageOf(e), now: await $.clock.now() })
    return next(e)
  })

  on('turn.step', async function* ($, e, next) {
    const done = yield* next(e)
    if (e.agentId === undefined) {
      const u = done.usage
      await set($, {
        model: e.model,
        effort: e.effort === undefined ? null : String(e.effort),
        ...(u ? { step: { out: u.output_tokens, cacheRead: u.cache_read_input_tokens, cacheWrite: u.cache_creation_input_tokens } } : {}),
      })
    }
    return done
  })

  on('turn.complete', async ($, e, next) => {
    const done = await next(e)
    if (e.agentId === undefined) await refresh($)
    return done
  })

  on('tool.call', { tool: 'Edit' }, async ($, e, next) => {
    const ran = await next(e)
    if (ran.deny === undefined && !ran.isError) await count($, ran.result)
    return ran
  })
  on('tool.call', { tool: 'Write' }, async ($, e, next) => {
    const ran = await next(e)
    if (ran.deny === undefined && !ran.isError) await count($, ran.result)
    return ran
  })

  // The desktop app only: the terminal and VS Code keep the statusLine script.
  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (e.surface !== 'desktop' || e.props.hasSurvey) return next(e)
    const b = await read($, bar)
    if (b.project === '') return next(e)
    const { Box, Svg } = $.ui.resolve(e)
    const maxWidth = Math.max(320, (e.props.bodyColumns || 100) * 7.5)
    const d = draw(b, e.props.isWorking, maxWidth)
    return (
      <Box>
        <Svg source={d.source} alt={describe(b, e.props.isWorking)} width={d.width} height={d.height} />
      </Box>
    )
  })
}
