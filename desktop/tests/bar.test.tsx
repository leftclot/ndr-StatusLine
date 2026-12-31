import { expect, test } from 'claude-code/testing'

import { costRate, draw, forecast, modelName, short, span, themeOf } from '../hooks/draw'
import { running, startedBy, without } from '../hooks/jobs'
import { parseGit } from '../hooks/register'
import { CHOICES, DEFAULTS, ITEMS, applyWords, hex, normalize, oneEmoji } from '../hooks/settings'
import { THEMES, contrast, inkOn } from '../hooks/themes'

declare const setTimeout: (run: (v?: unknown) => void, ms: number) => void

const BAND = {
  plugin: 'ndr-statusline', component: 'AbovePrompt',
  props: { hasSurvey: false, isCollapsed: false, isWorking: true, maxRows: 10, bodyColumns: 120, scroll: { offset: 0, bodyRows: 10 }, view: {} },
} as const

const kept: any[] = []
const engine = (on: any, every: any = () => ({ value: undefined })) => {
  on('session.start', (_: any, e: any) => ({ cwd: e.cwd }))
  on('session.root', () => ({ value: 'S:\\work\\My <App>' }))
  on('session.model', () => ({ value: 'claude-opus-5-6' }))
  on('session.usage', () => ({ value: {
    startedAt: 0, context: { window: 200000, tokens: 84000, percent: 42 }, cost: { usd: 1.234 },
    rateLimits: [{ kind: 'five_hour', percentUsed: 55 }, { kind: 'seven_day', percentUsed: 85 }],
  } }))
  on('session.turns', () => ({ value: 3 }))
  on('store.get', () => ({ value: undefined }))
  on('store.set', (_: any, e: any) => { kept.push(e); return { value: undefined } })
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('command.register', () => ({ value: { command: 'ndr-statusline' } }))
  on('process.run', () => ({ value: { exitCode: 0, stdout: '## main...origin/main\n M a.ts\n?? b.ts\n', stderr: '', isStdoutTruncated: false, isStderrTruncated: false } }))
  on('clock.now', () => ({ value: 0 }))
  on('clock.every', every)
  on('tool.call', () => ({ result: { structuredPatch: [{ lines: ['+a', '+b', '-c', ' d'] }] } }))
  on('ui.render', ($: any, e: any) => { const { Text } = $.ui.resolve(e); return <Text>engine</Text> })
}

test('desktop shows the bar; terminal and vscode are left alone', async ($, on) => {
  engine(on)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.tool.call({ tool: 'Edit', file_path: 'a', old_string: 'c', new_string: 'a' } as never)
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' } as never)
  const svg: any = await ui.find({ type: 'Svg' } as never)
  const all = JSON.stringify(svg)
  for (const s of ['My &lt;App&gt;', 'main!?', 'Opus 5.6', '42%', '55%', '85%', '~$1.23', '+2', '-1']) expect(all.includes(s)).toBe(true)
  await ui.unmount()
  for (const surface of ['terminal', 'vscode'] as const) {
    const other = await $.ui.mount({ ...BAND, surface } as never)
    expect((await other.find({ type: 'Text' } as never))?.text).toBe('engine')
    await other.unmount()
  }
})

test('formats match the PowerShell script', () => {
  expect(short(999)).toBe('999')
  expect(short(84000)).toBe('84.0k')
  expect(short(1500000)).toBe('1.5M')
  expect(span(90_000_000)).toBe('1d1h')
  expect(span(5_400_000)).toBe('1h30m')
  expect(span(-1)).toBe('now')
  expect(modelName('claude-haiku-4-5-20251001')).toBe('Haiku 4.5')
  expect(modelName('claude-sonnet-4-20250514')).toBe('Sonnet 4')
  expect(parseGit('## No commits yet on dev\nA  x\n')).toEqual({ branch: 'dev', flags: '+', ahead: 0, behind: 0 })
  expect(parseGit('## main...origin/main [ahead 2, behind 1]\n')).toEqual({ branch: 'main', flags: '', ahead: 2, behind: 1 })
  expect(parseGit('')).toBe(null)
})

const FULL: any = { status: 'idle', jobs: [], mark: 0, project: 'p', git: { branch: 'main', flags: '!', ahead: 1, behind: 2 }, model: 'claude-opus-5-6', effort: 'high',
  percent: 95, tokensIn: 190000, step: { input: 100, out: 1200, cacheRead: 180000, cacheWrite: 900 }, added: 1, removed: 2, usd: 3, turns: 4,
  startedAt: 0, cacheExpires: 9e6, now: 3600_000, limits: [{ kind: 'five_hour', percent: 30, resetsAt: 3600_000 * 4 }, { kind: 'seven_day', percent: 60, resetsAt: 9e8 }] }
const all = Object.fromEntries(Object.keys(ITEMS).map(k => [k, true]))
const none = Object.fromEntries(Object.keys(ITEMS).map(k => [k, false]))

test('a narrow window wraps instead of overflowing, in every look', () => {
  for (const font of CHOICES.font.options) for (const shape of CHOICES.shape.options) for (const size of CHOICES.size.options)
    for (const meter of CHOICES.meter.options) for (const icons of CHOICES.icons.options) {
      const s = { ...DEFAULTS, font: font.value, shape: shape.value, size: size.value, meter: meter.value, icons: icons.value, show: all }
      const d = draw(FULL, s, false, 460)
      expect(d.width <= 466).toBe(true)
      expect(d.source.length < 131072).toBe(true)
      expect(/NaN|undefined/.test(d.source)).toBe(false)
    }
  expect(draw(FULL, DEFAULTS, false, 1000).height).toBe(44)
  expect(/NaN|undefined/.test(draw(FULL, { ...DEFAULTS, icons: 'dot', show: none }, false, 900).source)).toBe(false)
})

test('every theme reads, dark and light', () => {
  const low: string[] = []
  for (const [k, v] of Object.entries(THEMES)) for (const mode of ['dark', 'light'] as const) {
    const t = v[mode]
    for (const p of ['project', 'git', 'model', 'cost'] as const) if (contrast(t[p], inkOn(t[p], t.ink)) < 4.4) low.push(`${k} ${mode} ${p} ${contrast(t[p], inkOn(t[p], t.ink)).toFixed(1)}`)
    if (contrast(t.strip, t.text) < 4.5) low.push(`${k} ${mode} text`)
    if (`${k} ${mode}` !== 'tokyo-night dark') for (const p of ['good', 'warn', 'bad', 'info', 'dim'] as const) if (contrast(t.strip, t[p]) < (p === 'dim' ? 3 : 4)) low.push(`${k} ${mode} ${p} ${contrast(t.strip, t[p]).toFixed(1)}`)
  }
  for (const theme of Object.keys(THEMES)) for (const mode of ['dark', 'light']) {
    const t = themeOf({ ...DEFAULTS, theme, mode, shape: 'text' })
    for (const p of ['project', 'git', 'model', 'cost'] as const) if (contrast(t[p], mode === 'light' ? '#faf9f5' : '#262624') < 4) low.push(`${theme} ${mode} bare ${p}`)
  }
  expect(low).toEqual([])
})

test('forecast and cost rate', () => {
  expect(forecast(FULL)).toBe(75)
  expect(costRate(FULL)).toBe(3)
  expect(costRate({ ...FULL, now: 1000 })).toBe(null)
})

test('stored settings are made whole and safe', () => {
  expect(normalize(undefined)).toEqual(DEFAULTS)
  expect(normalize({ theme: 'nope', colors: { git: '"/><script>' }, show: { cost: 'yes' } })).toEqual(DEFAULTS)
  expect(hex('F80')).toBe('#ff8800')
  expect(hex('red')).toBe('')
  expect(['🚀🚀', ' 👩🏽‍💻 hi', '🇸🇬', '❤️x', '', '<b>'].map(oneEmoji)).toEqual(['🚀', '👩🏽‍💻', '🇸🇬', '❤️', '', '<'])
  expect(draw({ ...FULL, percent: 5 }, { ...DEFAULTS, emoji: { ...DEFAULTS.emoji, idle: '<' } }, false, 900).source.includes('><<')).toBe(false)
})

test('the panel changes the bar and keeps the choice', async ($, on) => {
  engine(on)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const pane = await $.ui.mount({ plugin: 'ndr-statusline', component: 'Pane', requestId: 'ndr-statusline', surface: 'desktop',
    props: { title: 'Status line', isFocused: false, bodyColumns: 60, placement: 'dock', scroll: { offset: 0, bodyRows: 40 }, view: {} } } as never)
  await (pane as any).select({ key: 'theme', value: 'neon' })
  await (pane as any).press({ key: 'show-cost' })
  await (pane as any).input({ key: 'color-project', text: '#ff8800' })
  await (pane as any).input({ key: 'emoji-running', text: '🚀' })
  const band = await $.ui.mount({ ...BAND, surface: 'desktop' } as never)
  const svg = JSON.stringify(await band.find({ type: 'Svg' } as never))
  expect(svg.includes(THEMES.neon!.dark.git)).toBe(true)
  expect(svg.includes('#ff8800')).toBe(true)
  expect(svg.includes('🚀')).toBe(true)
  expect(svg.includes('~$1.23')).toBe(false)
  expect(JSON.stringify(kept.at(-1)).includes('#ff8800')).toBe(true)
  await pane.unmount(); await band.unmount()
})

const note = (id: string, status: string) => `{"type":"queue-operation","content":"<task-notification>\\n<task-id>${id}</task-id>\\n<status>${status}</status>\\n</task-notification>"}\n`

test('the icon follows a background command from start to end', async ($, on) => {
  const ticks: any[] = []
  engine(on, (_: any, e: any) => new Promise(run => ticks.push({ ms: e.ms, run })))
  let transcript = 'x'.repeat(50)
  on('session.info', () => ({ value: { transcriptPath: '/t.jsonl' } }))
  on('fs.stat', () => ({ value: { kind: 'file', size: transcript.length, mtimeMs: 0, isLink: false } }))
  on('fs.read', (_: any, e: any) => ({ value: transcript.slice(e.offset, e.offset + e.length) }))
  on('session.state', (_: any, e: any) => ({ status: e.status }))
  on('classic.Stop', () => ({}))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const band = await $.ui.mount({ ...BAND, props: { ...BAND.props, isWorking: false }, surface: 'desktop' } as never)
  const icon = async () => /🏃|⏳|🪹/u.exec(JSON.stringify(await band.find({ type: 'Svg' } as never)))?.[0]
  const poll = async () => { for (const t of ticks.splice(0)) t.ms === 3000 ? t.run({ value: undefined }) : ticks.push(t); await new Promise(r => setTimeout(r, 30)) }
  const state = (status: string) => ($ as any).session.state({ status })
  const stop = (tasks: any[]) => ($ as any).classic.Stop({ hook_event_name: 'Stop', background_tasks: tasks })
  const shell = (id: string) => ({ id, type: 'shell', status: 'running', description: '' })

  await state('busy'); expect(await icon()).toBe('🏃')
  await state('waiting'); expect(await icon()).toBe('⏳')
  await state('busy'); await stop([]); await state('idle'); expect(await icon()).toBe('🪹')
  // Commands are left running: still 🏃 once the reply has ended.
  await state('busy'); await stop([shell('a'), shell('b')]); await state('idle'); expect(await icon()).toBe('🏃')
  await poll(); expect(await icon()).toBe('🏃')
  // One is stopped by hand, then the other: no event, only the transcript.
  transcript += note('a', 'killed'); await poll(); expect(await icon()).toBe('🏃')
  transcript += note('b', 'killed'); await poll(); expect(await icon()).toBe('🪹')
  await band.unmount()
})

test('background tasks: which count, and when they end', () => {
  expect(running([{ id: 'a', type: 'shell', status: 'running' }, { id: 'b', type: 'subagent', status: 'running' }, { id: 'c', type: 'shell', status: 'completed' }])).toEqual(['a'])
  expect(startedBy('Bash', { backgroundTaskId: 'x' })).toBe('x')
  expect(startedBy('Bash', { stdout: '' })).toBe(null)
  expect(startedBy('Monitor', { taskId: 'm' })).toBe('m')
  // A monitor's report names its task with no status: it goes on.
  const report = '<task-notification><task-id>m</task-id><event>hi</event></task-notification>'
  expect(without(['m', 'x'], report + note('x', 'completed'))).toEqual(['m'])
})

test('words after the command change the look', async ($, on) => {
  const { look, unknown } = applyWords(DEFAULTS, 'Neon light capsule project=#f80 running=🚀 +forecast -cost wobble git=red')
  expect([look.theme, look.mode, look.shape, look.colors.project, look.emoji.running, look.show.forecast, look.show.cost]).toEqual(['neon', 'light', 'capsule', '#ff8800', '🚀', true, false])
  expect(unknown).toEqual(['wobble', 'git=red'])
  expect(applyWords(look, 'reset').look).toEqual(DEFAULTS)
  // No word may mean two things.
  const values = Object.values(CHOICES).flatMap(c => c.options.map(o => o.value))
  expect(new Set(values).size).toBe(values.length)

  engine(on)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  expect(((await ($ as any).command.run({ command: 'ndr-statusline', args: 'forest' })) as any).text).toBe('Status line updated.')
  const band = await $.ui.mount({ ...BAND, surface: 'desktop' } as never)
  expect(JSON.stringify(await band.find({ type: 'Svg' } as never)).includes(THEMES.forest!.dark.project)).toBe(true)
  await band.unmount()
})
