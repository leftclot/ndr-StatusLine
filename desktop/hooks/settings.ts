import type { Look } from '../types'
import { THEMES } from './themes'

export type Choice = { value: string; label: string }

export const CHOICES: Record<'theme' | 'mode' | 'font' | 'shape' | 'size' | 'meter' | 'icons', { label: string; options: Choice[] }> = {
  theme: { label: 'Theme', options: Object.entries(THEMES).map(([value, t]) => ({ value, label: t.name })) },
  mode: { label: 'Dark or light', options: [{ value: 'dark', label: 'Dark' }, { value: 'light', label: 'Light' }] },
  font: {
    label: 'Font',
    options: [
      { value: 'system', label: 'System (Consolas)' },
      { value: 'jetbrains', label: 'JetBrains Mono' },
      { value: 'space', label: 'Space Mono' },
    ],
  },
  shape: {
    label: 'Shape',
    options: [
      { value: 'arrow', label: 'Arrows' },
      { value: 'capsule', label: 'Capsules' },
      { value: 'text', label: 'Text only' },
    ],
  },
  size: { label: 'Size', options: [{ value: 'small', label: 'Small' }, { value: 'medium', label: 'Medium' }, { value: 'large', label: 'Large' }] },
  meter: {
    label: 'Meters',
    options: [{ value: 'cells', label: 'Cells' }, { value: 'bar', label: 'Smooth bar' }, { value: 'percent', label: 'Percent only' }],
  },
  icons: { label: 'Icons', options: [{ value: 'emoji', label: 'Emoji' }, { value: 'dot', label: 'Coloured dot' }] },
}

/** What can be shown, and whether it is on to begin with. */
export const ITEMS: Record<string, { label: string; on: boolean }> = {
  project: { label: 'Project', on: true },
  git: { label: 'Git branch', on: true },
  sync: { label: 'Git ahead/behind', on: false },
  model: { label: 'Model', on: true },
  effort: { label: 'Effort', on: true },
  context: { label: 'Context', on: true },
  tokens: { label: 'Tokens', on: true },
  cache: { label: 'Cache read/write', on: true },
  cacheHit: { label: 'Cache hit rate', on: false },
  cacheTimer: { label: 'Cache timer', on: false },
  lines: { label: 'Lines changed', on: true },
  turns: { label: 'Turns', on: false },
  duration: { label: 'Session time', on: false },
  fiveHour: { label: '5-hour usage', on: true },
  forecast: { label: '5-hour forecast', on: false },
  sevenDay: { label: '7-day usage', on: true },
  cost: { label: 'Cost', on: true },
  costRate: { label: 'Cost per hour', on: false },
}

export const COLORS = { project: 'Project', git: 'Git', model: 'Model', cost: 'Cost', strip: 'Bar background', text: 'Bar text' } as const

/** The emojis, each with what it stands for. */
export const EMOJI = {
  running: { label: 'Running', emoji: '🏃' },
  waiting: { label: 'Waiting for you', emoji: '⏳' },
  idle: { label: 'Finished', emoji: '🪹' },
  low: { label: 'Context under 20%', emoji: '🟢' },
  mid: { label: 'Context from 20%', emoji: '⚡' },
  high: { label: 'Context from 70%', emoji: '🔥' },
  full: { label: 'Context from 90%', emoji: '🚨' },
} as const

export const DEFAULTS: Look = {
  theme: 'tokyo-night', mode: 'dark', font: 'system', shape: 'arrow', size: 'medium', meter: 'cells', icons: 'emoji',
  colors: { project: '', git: '', model: '', cost: '', strip: '', text: '' },
  emoji: { running: '', waiting: '', idle: '', low: '', mid: '', high: '', full: '' },
  show: Object.fromEntries(Object.entries(ITEMS).map(([k, i]) => [k, i.on])),
}

/** '#abc', 'abc' and '#aabbcc' read as '#aabbcc'; '' for anything else. */
export const hex = (s: unknown) => {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(String(s ?? '').trim())
  if (!m) return ''
  const h = m[1]!.toLowerCase()
  return `#${h.length === 3 ? [...h].map(c => c + c).join('') : h}`
}

/** The first whole character of what was typed, so one emoji; '' for none. */
export const oneEmoji = (s: unknown) => {
  const typed = String(s ?? '').trim()
  // A joined emoji (a person with a job, a flag, a skin tone) is several code points.
  const m = /^(?:\p{RI}\p{RI}|\P{M}[\p{M}\uFE0F\u{1F3FB}-\u{1F3FF}]*(?:\u200D\P{M}[\p{M}\uFE0F\u{1F3FB}-\u{1F3FF}]*)*)/u.exec(typed)
  return m ? m[0] : ''
}

/** Stored settings made whole: an unknown or missing value takes its default. */
export const normalize = (raw: unknown): Look => {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<Look>
  const pick = (k: keyof typeof CHOICES) => (CHOICES[k].options.some(o => o.value === r[k]) ? r[k]! : DEFAULTS[k])
  return {
    theme: pick('theme'), mode: pick('mode'), font: pick('font'), shape: pick('shape'), size: pick('size'), meter: pick('meter'), icons: pick('icons'),
    colors: Object.fromEntries(Object.keys(COLORS).map(k => [k, hex(r.colors?.[k as keyof typeof COLORS])])) as Look['colors'],
    emoji: Object.fromEntries(Object.keys(EMOJI).map(k => [k, oneEmoji(r.emoji?.[k as keyof typeof EMOJI])])) as Look['emoji'],
    show: Object.fromEntries(Object.keys(ITEMS).map(k => [k, typeof r.show?.[k] === 'boolean' ? r.show[k]! : DEFAULTS.show[k]!])),
  }
}

/**
 * Applies what was typed after the command: `neon light capsule`, `project=#ff8800`,
 * `running=🚀`, `+forecast -cost`, `reset`. Words it does not know come back.
 */
export const applyWords = (look: Look, words: string) => {
  const unknown: string[] = []
  for (const word of words.split(/[\s,]+/).filter(Boolean)) {
    const [key, value] = word.split('=', 2) as [string, string | undefined]
    const low = key.toLowerCase()
    const choice = (Object.keys(CHOICES) as (keyof typeof CHOICES)[]).find(k => CHOICES[k].options.some(o => o.value === low))
    const item = Object.keys(ITEMS).find(k => k.toLowerCase() === low.slice(1))
    if (low === 'reset') look = DEFAULTS
    else if (value !== undefined && Object.hasOwn(COLORS, low) && (value === '' || hex(value) !== '')) look = { ...look, colors: { ...look.colors, [low]: hex(value) } }
    else if (value !== undefined && Object.hasOwn(EMOJI, low)) look = { ...look, emoji: { ...look.emoji, [low]: oneEmoji(value) } }
    else if (value === undefined && choice) look = { ...look, [choice]: low }
    else if (value === undefined && item && /^[+-]/.test(low)) look = { ...look, show: { ...look.show, [item]: low[0] === '+' } }
    else unknown.push(word)
  }
  return { look, unknown }
}
