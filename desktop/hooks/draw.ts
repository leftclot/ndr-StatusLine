// Draws the bar as one SVG from the session's figures and the person's settings.
import type { Bar, Look } from '../types'
import { FACES } from './faces'
import { EMOJI } from './settings'
import { THEMES, inkOn, rampAt, readable } from './themes'
import type { Theme } from './themes'

const PX = 12
const H = 20
const GAP = 4
const SEG_GAP = 14
const SCALE: Record<string, number> = { small: 0.88, medium: 1, large: 1.2 }

type Piece = { width: number; svg: (x: number, y: number) => string }
type Pill = { fill: string; pieces: (ink: string) => Piece[] }

const n1 = (n: number) => String(Math.round(n * 10) / 10)
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const cut = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s)

const plain = (s: string, color: string, x: number, y: number, width: number) =>
  `<text x="${n1(x)}" y="${y + 14}" fill="${color}" textLength="${n1(width)}" xml:space="preserve">${esc(s)}</text>`

/** Text in the system's code font, or in a bundled face drawn from its outlines. */
const text = (s: string, color: string, font: string): Piece => {
  const face = FACES[font]
  if (!face) {
    const width = [...s].length * 6.6 // a 12px Consolas character
    return { width, svg: (x, y) => (s === '' ? '' : plain(s, color, x, y, width)) }
  }
  const step = (face.advance / 1000) * PX
  return {
    width: [...s].length * step,
    svg: (x, y) =>
      [...s]
        .map((c, i) => {
          const at = x + i * step, d = face.glyphs[c]
          if (c === ' ') return ''
          return d === undefined
            ? plain(c, color, at, y, step)
            : `<path transform="translate(${n1(at)} ${y + 14.2}) scale(${PX / 1000})" d="${d}" fill="${color}"/>`
        })
        .join(''),
  }
}
const space = (width: number): Piece => ({ width, svg: () => '' })
const emoji = (s: string): Piece => ({
  width: 18,
  svg: (x, y) => `<text x="${n1(x)}" y="${y + 15}" font-size="13" font-family="'Segoe UI Emoji','Apple Color Emoji',sans-serif">${esc(s)}</text>`,
})
const dot = (color: string): Piece => ({ width: 12, svg: (x, y) => `<circle cx="${n1(x + 4)}" cy="${y + 10}" r="4" fill="${color}"/>` })
const branchIcon = (color: string): Piece => ({
  width: 13,
  svg: (x, y) =>
    `<g transform="translate(${n1(x)} ${y + 4})" fill="none" stroke="${color}" stroke-width="1.4"><circle cx="2.5" cy="2" r="1.5"/><circle cx="2.5" cy="10" r="1.5"/><circle cx="8" cy="3.5" r="1.5"/><path d="M2.5 3.5v5M8 5c0 2.5-5.5 1.5-5.5 3.5"/></g>`,
})
const diamond = (color: string): Piece => ({
  width: 12,
  svg: (x, y) => `<path transform="translate(${n1(x)} ${y + 5.5})" d="M4.5 0L9 4.5L4.5 9L0 4.5Z" fill="${color}"/>`,
})
const clock = (color: string): Piece => ({
  width: 12,
  svg: (x, y) => `<g transform="translate(${n1(x)} ${y + 5.5})"><circle cx="4.5" cy="4.5" r="4" fill="none" stroke="${color}"/><circle cx="4.5" cy="4.5" r="1.3" fill="${color}"/></g>`,
})

export const levelColor = (pct: number, t: Theme) => (pct >= 80 ? t.bad : pct >= 50 ? t.warn : t.good)

/** The meter for a percentage. No colour given means the low to full gradient. */
const meter = (kind: string, pct: number, color: string | null, t: Theme): Piece[] => {
  if (kind === 'percent') return []
  if (kind === 'bar') {
    const at = Math.min(1, Math.max(0, pct / 100))
    return [{
      width: 40,
      svg: (x, y) =>
        `<rect x="${n1(x)}" y="${y + 7}" width="40" height="6" rx="3" fill="${t.dim}" opacity="0.45"/>` +
        (at > 0 ? `<rect x="${n1(x)}" y="${y + 7}" width="${n1(Math.max(6, 40 * at))}" height="6" rx="3" fill="${color ?? rampAt(t, at)}"/>` : ''),
    }, space(6)]
  }
  const filled = Math.min(5, Math.round((pct / 100) * 5))
  return [{
    width: 40,
    svg: (x, y) =>
      [0, 1, 2, 3, 4]
        .map(i => {
          const on = i < filled
          return `<rect x="${n1(x + i * 8)}" y="${y + 5}" width="7" height="10" rx="1" fill="${on ? (color ?? rampAt(t, i / 4)) : t.dim}"${on ? '' : ' opacity="0.45"'}/>`
        })
        .join(''),
  }, space(5)]
}

export const short = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1000 ? `${(n / 1000).toFixed(1)}k` : `${n}`)

export const span = (ms: number) => {
  const s = Math.floor(ms / 1000)
  if (s <= 0) return 'now'
  const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60)
  return d > 0 ? `${d}d${h}h` : h > 0 ? `${h}h${m}m` : `${m}m`
}

/** claude-opus-5-6 reads "Opus 5.6"; an id of another shape stays as it is. */
export const modelName = (id: string) => {
  const m = /claude-([a-z]+)-(\d+)(?:-(\d{1,2}))?(?!\d)/.exec(id)
  return m ? `${m[1]![0]!.toUpperCase()}${m[1]!.slice(1)} ${m[2]}${m[3] ? `.${m[3]}` : ''}` : id
}

/** Where the 5-hour window ends up at this pace; null in its first half hour, when the pace says little. */
export const forecast = (b: Bar) => {
  const l = b.limits.find(x => x.kind === 'five_hour')
  if (!l || l.resetsAt === null) return null
  const window = 5 * 3600_000, gone = window - (l.resetsAt - b.now)
  return gone < window / 10 || gone > window ? null : Math.round((l.percent * window) / gone)
}

/** Dollars an hour since the session began; null in its first five minutes. */
export const costRate = (b: Bar) => {
  const ms = b.startedAt === null ? 0 : b.now - b.startedAt
  return b.usd === null || ms < 300_000 ? null : b.usd / (ms / 3600_000)
}

export const costText = (b: Bar) => (b.usd === null ? null : `${b.limits.length > 0 ? '~' : ''}$${b.usd.toFixed(2)}`)

const widthOf = (ps: Piece[]) => ps.reduce((w, p) => w + p.width, 0)
const paint = (ps: Piece[], x: number, y: number) => {
  let out = ''
  for (const p of ps) {
    out += p.svg(x, y)
    x += p.width
  }
  return out
}

/** A run of pills in the chosen shape. */
const pills = (list: Pill[], shape: string, ink: [string, string], x: number, y: number) => {
  let back = '', front = ''
  list.forEach((p, i) => {
    const isFirst = i === 0, isLast = i === list.length - 1
    const pieces = p.pieces(shape === 'text' ? p.fill : inkOn(p.fill, ink))
    const w = widthOf(pieces)
    if (shape === 'text') {
      front += paint(pieces, x, y)
      x += w + (isLast ? 0 : SEG_GAP)
      return
    }
    if (shape === 'capsule') {
      back += `<rect x="${n1(x)}" y="${y}" width="${n1(w + 20)}" height="${H}" rx="10" fill="${p.fill}"/>`
      front += paint(pieces, x + 10, y)
      x += w + 20 + (isLast ? 0 : 4)
      return
    }
    const full = w + (isFirst ? 20 : 22)
    const right = isLast ? `H${n1(x + full - 10)}a10 10 0 0 1 0 ${H}` : `H${n1(x + full)}l7 ${H / 2}l-7 ${H / 2}`
    const close = isFirst ? `H${n1(x + 10)}a10 10 0 0 1 0 -${H}Z` : `H${n1(x)}Z`
    back = `<path d="M${n1(isFirst ? x + 10 : x)} ${y}${right}${close}" fill="${p.fill}"/>${back}` // earlier pills on top, so arrows overlap
    front += paint(pieces, x + (isFirst ? 10 : 12), y)
    x += full
  })
  return { svg: back + front, end: x }
}

const segments = (b: Bar, s: Look, t: Theme): Piece[][] => {
  const out: Piece[][] = []
  const w = (words: string, color: string) => text(words, color, s.font)
  const add = (...ps: Piece[]) => { if (ps.length > 0) out.push(ps) }

  if (s.show.context && b.percent !== null) {
    const p = Math.round(b.percent)
    add(
      ...(s.icons === 'emoji' ? [emoji(emojiOf(s, p >= 90 ? 'full' : p >= 70 ? 'high' : p >= 20 ? 'mid' : 'low')), space(2)] : [w('ctx ', t.dim)]),
      ...meter(s.meter, p, null, t),
      w(`${p}%`, t.text),
    )
  }
  const tokens: Piece[] = []
  if (s.show.tokens && b.tokensIn !== null) tokens.push(w(`↑${short(b.tokensIn)}${b.step ? ` ↓${short(b.step.out)}` : ''} `, t.info))
  if (s.show.cache && b.step) tokens.push(w('cr:', t.dim), w(short(b.step.cacheRead), t.text), w(' cw:', t.dim), w(`${short(b.step.cacheWrite)} `, t.text))
  if (s.show.cacheHit && b.step) {
    const all = b.step.cacheRead + b.step.cacheWrite + b.step.input
    if (all > 0) tokens.push(w('hit:', t.dim), w(`${Math.round((b.step.cacheRead / all) * 100)}% `, t.text))
  }
  if (tokens.length > 0) add(...tokens, space(-w(' ', '').width)) // the last trailing space
  if (s.show.cacheTimer && b.cacheExpires !== null) {
    const left = b.cacheExpires - b.now
    add(w('cache ', t.dim), left > 0 ? w(left < 60_000 ? '<1m' : span(left), t.text) : w('cold', t.warn))
  }
  if (s.show.lines) add(w(`+${b.added}`, t.good), w(` -${b.removed}`, t.bad))
  if (s.show.turns) add(w(`${b.turns}`, t.text), w(b.turns === 1 ? ' turn' : ' turns', t.dim))
  if (s.show.duration && b.startedAt !== null) add(w('up ', t.dim), w(b.now - b.startedAt < 60_000 ? '<1m' : span(b.now - b.startedAt), t.text))

  for (const [kind, label, isOn] of [['five_hour', '5h', s.show.fiveHour], ['seven_day', '7d', s.show.sevenDay]] as const) {
    const l = b.limits.find(x => x.kind === kind)
    if (!isOn || !l) continue
    const p = Math.round(l.percent), c = levelColor(p, t)
    const seg = [w(`${label} `, t.text), ...meter(s.meter, p, c, t), w(`${p}%`, c)]
    const ends = kind === 'five_hour' && s.show.forecast ? forecast(b) : null
    if (ends !== null) seg.push(w('→', t.dim), w(`${ends}%`, levelColor(ends, t)))
    if (l.resetsAt !== null) seg.push(space(6), clock(t.dim), w(span(l.resetsAt - b.now), t.dim))
    add(...seg)
  }
  const rate = s.show.costRate ? costRate(b) : null
  if (rate !== null) add(w(`$${rate.toFixed(2)}`, t.text), w('/h', t.dim))
  return out
}

/** The one thing the icon tells: a background task counts as running after Claude's reply has ended. */
export const stateOf = (b: Bar, isWorking: boolean) =>
  b.status === 'waiting' ? 'waiting' : b.status === 'busy' || isWorking || b.jobs.length > 0 ? 'running' : 'idle'

const emojiOf = (s: Look, k: keyof typeof EMOJI) => s.emoji[k] || EMOJI[k].emoji

export const themeOf = (s: Look): Theme => {
  const t = (THEMES[s.theme] ?? THEMES['tokyo-night']!)[s.mode === 'light' ? 'light' : 'dark']
  const own: Theme = { ...t, ...Object.fromEntries(Object.entries(s.colors).filter(([, v]) => v !== '')) }
  if (s.shape === 'text') for (const k of ['project', 'git', 'model', 'cost'] as const) own[k] = readable(own[k], s.mode === 'light')
  return own
}

export const draw = (b: Bar, s: Look, isWorking: boolean, space_: number) => {
  const t = themeOf(s), scale = SCALE[s.size] ?? 1, maxWidth = space_ / scale
  let svg = '', right = 0, y = 0

  const top: Pill[] = []
  if (s.show.project) top.push({ fill: t.project, pieces: ink => [text(cut(b.project, 40), ink, s.font)] })
  if (s.show.git && b.git) {
    const g = b.git
    const sync = s.show.sync ? `${g.ahead ? ` ↑${g.ahead}` : ''}${g.behind ? ` ↓${g.behind}` : ''}` : ''
    top.push({ fill: t.git, pieces: ink => [branchIcon(ink), text(`${cut(g.branch, 40)}${g.flags}${sync}`, ink, s.font)] })
  }
  if (b.model && (s.show.model || (s.show.effort && b.effort))) {
    const words = [s.show.model ? modelName(b.model) : '', s.show.effort ? (b.effort ?? '') : ''].filter(Boolean).join(' · ')
    top.push({ fill: t.model, pieces: ink => [diamond(ink), text(words, ink, s.font)] })
  }
  const state = stateOf(b, isWorking)
  const icon = s.icons === 'emoji' ? emoji(emojiOf(s, state)) : dot({ running: t.good, waiting: t.warn, idle: t.dim }[state])
  const first = pills(top, s.shape, t.ink, icon.width + 6, y)
  svg += icon.svg(2, y) + first.svg
  right = first.end
  y += H + GAP

  // Line 2, wrapped onto more strips where the window is too narrow for one.
  const cost = s.show.cost ? costText(b) : null
  const costWidth = cost === null ? 0 : text(cost, '', s.font).width + 28
  const rows: Piece[][] = [[]]
  for (const seg of segments(b, s, t)) {
    const row = rows[rows.length - 1]!
    if (row.length > 0 && widthOf(row) + SEG_GAP + widthOf(seg) + 20 > maxWidth - costWidth) rows.push([...seg])
    else row.push(...(row.length > 0 ? [space(SEG_GAP)] : []), ...seg)
  }
  rows.forEach((pieces, i) => {
    const list: Pill[] = pieces.length > 0 ? [{ fill: t.strip, pieces: () => pieces }] : []
    if (i === rows.length - 1 && cost !== null) list.push({ fill: t.cost, pieces: ink => [text(cost, ink, s.font)] })
    if (list.length === 0) return
    const line = pills(list, s.shape, t.ink, 0, y)
    svg += line.svg
    right = Math.max(right, line.end)
    y += H + GAP
  })

  const width = Math.ceil(right) + 2, height = y - GAP
  return {
    width: Math.round(width * scale),
    height: Math.round(height * scale),
    source: `<svg xmlns="http://www.w3.org/2000/svg" width="${Math.round(width * scale)}" height="${Math.round(height * scale)}" viewBox="0 0 ${width} ${height}" font-family="Consolas,ui-monospace,Menlo,monospace" font-size="${PX}">${svg}</svg>`,
  }
}

export const describe = (b: Bar, s: Look, isWorking: boolean) =>
  [
    { waiting: 'waiting for you', running: b.status === 'idle' && !isWorking ? 'background task running' : 'running', idle: 'finished' }[stateOf(b, isWorking)],
    s.show.project && b.project,
    s.show.git && b.git && `${b.git.branch}${b.git.flags}`,
    s.show.model && b.model && modelName(b.model),
    s.show.effort && b.effort,
    s.show.context && b.percent !== null && `context ${Math.round(b.percent)}%`,
    s.show.lines && `+${b.added} -${b.removed} lines`,
    ...b.limits.filter(l => (l.kind === 'five_hour' ? s.show.fiveHour : l.kind === 'seven_day' && s.show.sevenDay)).map(l => `${l.kind.replace('_', ' ')} ${Math.round(l.percent)}%`),
    s.show.cost && costText(b),
  ].filter(Boolean).join(', ')
