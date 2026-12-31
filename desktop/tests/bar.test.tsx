import { expect, test } from 'claude-code/testing'

import { countdown, draw, modelName, short } from '../hooks/draw'
import { parseGit } from '../hooks/register'

const BAND = {
  plugin: 'ndr-statusline', component: 'AbovePrompt',
  props: { hasSurvey: false, isCollapsed: false, isWorking: true, maxRows: 10, bodyColumns: 120, scroll: { offset: 0, bodyRows: 10 }, view: {} },
} as const

const engine = (on: any) => {
  on('session.start', (_: any, e: any) => ({ cwd: e.cwd }))
  on('session.root', () => ({ value: 'S:\\work\\My <App>' }))
  on('session.model', () => ({ value: 'claude-opus-5-6' }))
  on('session.usage', () => ({ value: {
    startedAt: 0, context: { window: 200000, tokens: 84000, percent: 42 }, cost: { usd: 1.234 },
    rateLimits: [{ kind: 'five_hour', percentUsed: 55 }, { kind: 'seven_day', percentUsed: 85 }],
  } }))
  on('process.run', () => ({ value: { exitCode: 0, stdout: '## main...origin/main\n M a.ts\n?? b.ts\n', stderr: '', isStdoutTruncated: false, isStderrTruncated: false } }))
  on('clock.now', () => ({ value: 0 }))
  on('clock.every', () => ({ value: undefined }))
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
  expect(countdown(90_000_000, 0)).toBe('1d1h')
  expect(countdown(5_400_000, 0)).toBe('1h30m')
  expect(countdown(0, 1)).toBe('now')
  expect(modelName('claude-haiku-4-5-20251001')).toBe('Haiku 4.5')
  expect(modelName('claude-sonnet-4-20250514')).toBe('Sonnet 4')
  expect(parseGit('## No commits yet on dev\nA  x\n')).toEqual({ branch: 'dev', flags: '+' })
  expect(parseGit('')).toBe(null)
})

test('a narrow window wraps instead of overflowing', () => {
  const b = { status: 'idle', project: 'p', git: null, model: 'claude-opus-5-6', effort: 'high', percent: 95, tokensIn: 190000,
    step: { out: 1200, cacheRead: 180000, cacheWrite: 900 }, added: 1, removed: 2, usd: 3, now: 0,
    limits: [{ kind: 'five_hour', percent: 10, resetsAt: 9e6 }, { kind: 'seven_day', percent: 60, resetsAt: 9e8 }] } as const
  const wide = draw(b as never, false, 900), narrow = draw(b as never, false, 400)
  expect(wide.height).toBe(44)
  expect(narrow.height > 44).toBe(true)
  expect(narrow.width <= 402).toBe(true)
})
