import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register, SessionUsage } from 'claude-code'

import type { Bar, Git, Look } from '../types'
import { describe, draw, themeOf } from './draw'
import { running, startedBy, without } from './jobs'
import { CHOICES, COLORS, DEFAULTS, EMOJI, ITEMS, applyWords, hex, normalize, oneEmoji } from './settings'

const PANE = 'ndr-statusline'

const EMPTY: Bar = {
  status: 'idle', jobs: [], mark: 0, project: '', git: null, model: '', effort: null, percent: null, tokensIn: null,
  step: null, added: 0, removed: 0, limits: [], usd: null, startedAt: null, cacheExpires: null, turns: 0, now: 0,
}
const bar = atom({ plugin: 'ndr-statusline', key: 'bar' } as const, EMPTY, { shape: 'bar-3' })
const settings = atom({ plugin: 'ndr-statusline', key: 'settings' } as const, DEFAULTS, { shape: 'settings-1' })

const set = ($: EngineInterface, part: Partial<Bar>) => update($, bar, b => ({ ...b, ...part }))

/** Changes the look now and keeps it for later sessions. */
const change = async ($: EngineInterface, edit: (s: Look) => Look) => {
  const next = normalize(edit(await read($, settings)))
  await update($, settings, () => next)
  await $.store.set('settings', next)
}

const usageOf = (u: Pick<SessionUsage, 'context' | 'rateLimits' | 'cost' | 'promptCache'>): Partial<Bar> => ({
  percent: u.context.percent ?? null,
  tokensIn: u.context.tokens ?? null,
  usd: u.cost?.usd ?? null,
  cacheExpires: u.promptCache?.expiresAt ?? null,
  limits: u.rateLimits.map(l => ({ kind: l.kind, percent: l.percentUsed, resetsAt: l.resetsAt ? Date.parse(l.resetsAt) : null })),
})

export const parseGit = (out: string): Git | null => {
  const [head, ...files] = out.split(/\r?\n/).filter(l => l !== '')
  if (!head?.startsWith('## ')) return null
  const tracked = files.filter(f => !f.startsWith('??'))
  return {
    branch: head.slice(3).replace(/^No commits yet on /, '').replace(/\.\.\..*$/, ''),
    ahead: Number(/\[.*ahead (\d+)/.exec(head)?.[1] ?? 0),
    behind: Number(/\[.*behind (\d+)/.exec(head)?.[1] ?? 0),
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
  const usage = await $.session.usage()
  await set($, {
    project: root.split(/[\\/]/).filter(Boolean).pop() ?? root,
    git,
    model: await $.session.model(),
    now: await $.clock.now(),
    turns: await $.session.turns(),
    startedAt: usage.startedAt,
    ...usageOf(usage),
  })
}

/** How long the session's transcript is now, in bytes. */
const transcriptEnd = async ($: EngineInterface) => {
  const { transcriptPath } = await $.session.info()
  return transcriptPath === '' ? 0 : (await $.fs.stat(transcriptPath)).size
}

/**
 * Drops the tasks that have ended since. A task that ends by itself wakes
 * Claude, but one stopped by hand while Claude is idle raises no event: the
 * transcript's new lines are the only place that says so.
 */
const checkJobs = async ($: EngineInterface) => {
  const b = await read($, bar)
  if (b.jobs.length === 0) return
  const { transcriptPath } = await $.session.info()
  const end = await transcriptEnd($)
  const from = Math.max(b.mark, end - 4_000_000)
  if (end <= from) return
  const lines = await $.fs.read(transcriptPath, { offset: from, length: end - from })
  const left = without(b.jobs, lines)
  if (left.length < b.jobs.length) await update($, bar, now => ({ ...now, jobs: now.jobs.filter(id => left.includes(id) || !b.jobs.includes(id)) }))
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
    const kept = normalize(await $.store.get('settings'))
    await update($, settings, () => kept)
    await $.command.register({ name: 'ndr-statusline', description: 'Change the status line: theme, colours, emojis, font and what it shows' })
    await refresh($)
    $.clock.every(60_000, () => refresh($))
    $.clock.every(3_000, () => checkJobs($))
    return started
  })

  on('session.state', async ($, e, next) => {
    await set($, { status: e.status })
    return next(e)
  })

  // The end of a turn names every background task still going.
  on('classic.Stop', async ($, e, next) => {
    const jobs = running(e.background_tasks)
    const mark = await transcriptEnd($).catch(() => 0)
    await set($, { jobs, mark })
    return next(e)
  }).catch(($, e, next) => next(e))

  // A turn the person interrupts has no such end, so each start is noted too.
  on('tool.call', async ($, e, next) => {
    const ran = await next(e)
    const id = ran.deny === undefined ? startedBy(e.tool, ran.result) : null
    if (id !== null) await update($, bar, b => ({ ...b, jobs: [...b.jobs.filter(j => j !== id), id] }))
    return ran
  }).catch(($, e, next) => next(e))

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
        ...(u ? { step: { input: u.input_tokens, out: u.output_tokens, cacheRead: u.cache_read_input_tokens, cacheWrite: u.cache_creation_input_tokens } } : {}),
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
    const s = await read($, settings)
    const { Box, Button, Svg } = $.ui.resolve(e)
    const d = draw(b, s, e.props.isWorking, Math.max(320, (e.props.bodyColumns || 100) * 7.5 - 30))
    return (
      <Box alignItems="flex-start" gap={1}>
        <Svg source={d.source} alt={describe(b, s, e.props.isWorking)} width={d.width} height={d.height} />
        <Button key="settings" label="⚙" plain onPress={() => void $.ui.open({ id: PANE, title: 'Status line' })} />
      </Box>
    )
  })

  on('command.run', { command: 'ndr-statusline' }, async ($, e) => {
    if (e.args.trim() !== '') {
      const { unknown } = applyWords(await read($, settings), e.args)
      await change($, now => applyWords(now, e.args).look)
      return { text: unknown.length === 0 ? 'Status line updated.' : `Not recognised: ${unknown.join(', ')}. Type /ndr-statusline alone to see every option.` }
    }
    await $.ui.open({ id: PANE, title: 'Status line' })
    return { text: 'Status line settings opened.' }
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const { Box, Button, Input, Select, Text } = $.ui.resolve(e)
    const s = await read($, settings)
    return (
      <Box flexDirection="column" gap={1}>
        <Text dimColor>Changes show in the bar right away and are kept for new sessions.</Text>
        <Text bold>Look</Text>
        {(Object.keys(CHOICES) as (keyof typeof CHOICES)[]).map(k => (
          <Select
            key={k}
            label={CHOICES[k].label}
            options={CHOICES[k].options}
            value={s[k]}
            onSelect={value => change($, now => ({ ...now, [k]: value }))}
          />
        ))}
        <Text bold>Show</Text>
        <Box flexWrap="wrap" gap={1}>
          {Object.entries(ITEMS).map(([k, item]) => (
            <Button
              key={`show-${k}`}
              label={`${s.show[k] ? '✓' : '+'} ${item.label}`}
              variant={s.show[k] ? 'primary' : 'secondary'}
              onPress={() => change($, now => ({ ...now, show: { ...now.show, [k]: !now.show[k] } }))}
            />
          ))}
        </Box>
        <Text bold>Your own colours</Text>
        <Text dimColor>Type a colour code such as #ff8800, then Enter. Empty goes back to the theme's.</Text>
        {(Object.keys(COLORS) as (keyof typeof COLORS)[]).map(k => (
          <Input
            key={`color-${k}`}
            label={COLORS[k]}
            placeholder={themeOf({ ...s, colors: DEFAULTS.colors })[k]}
            value={s.colors[k]}
            onSubmit={value => {
              if (value.trim() !== '' && hex(value) === '') return $.ui.toast(`"${value}" is not a colour code. Try one like #ff8800`)
              void change($, now => ({ ...now, colors: { ...now.colors, [k]: hex(value) } }))
            }}
          />
        ))}
        <Text bold>Your own emojis</Text>
        <Text dimColor>Type or paste one emoji, then Enter. Windows key + . opens the emoji picker. Empty goes back to the usual one.</Text>
        {(Object.keys(EMOJI) as (keyof typeof EMOJI)[]).map(k => (
          <Input
            key={`emoji-${k}`}
            label={EMOJI[k].label}
            placeholder={EMOJI[k].emoji}
            value={s.emoji[k]}
            onSubmit={value => void change($, now => ({ ...now, emoji: { ...now.emoji, [k]: oneEmoji(value) } }))}
          />
        ))}
        <Button key="reset" label="Reset everything" onPress={() => change($, () => DEFAULTS)} />
      </Box>
    )
  })
}
