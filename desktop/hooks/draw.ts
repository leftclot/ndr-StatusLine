// Draws the bar as one SVG. Same layout, palette and thresholds as ~/.claude/statusline-command.ps1.
import type { Bar } from '../types'

const DARK = '#1a1b26', STRIP = '#292e42', TEXT = '#c0caf5', DIM = '#565f89'
const BLUE = '#7aa2f7', YELLOW = '#e0af68', PURPLE = '#bb9af7'
const GREEN = '#9ece6a', RED = '#f7768e', CYAN = '#7dcfff'

const CH = 6.6 // advance of a 12px Consolas character; textLength holds the text to it
const H = 20
const GAP = 4
const SEG_GAP = 14

type Piece = { width: number; svg: (x: number, y: number) => string }

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const cut = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s)

const text = (s: string, color: string): Piece => {
  const width = [...s].length * CH
  return {
    width,
    svg: (x, y) =>
      s === '' ? '' : `<text x="${x.toFixed(1)}" y="${y + 14}" fill="${color}" textLength="${width.toFixed(1)}" xml:space="preserve">${esc(s)}</text>`,
  }
}
const space = (width: number): Piece => ({ width, svg: () => '' })
const emoji = (s: string): Piece => ({
  width: 18,
  svg: (x, y) => `<text x="${x.toFixed(1)}" y="${y + 15}" font-size="13" font-family="'Segoe UI Emoji','Apple Color Emoji',sans-serif">${s}</text>`,
})
const branchIcon = (color: string): Piece => ({
  width: 13,
  svg: (x, y) =>
    `<g transform="translate(${x.toFixed(1)} ${y + 4})" fill="none" stroke="${color}" stroke-width="1.4"><circle cx="2.5" cy="2" r="1.5"/><circle cx="2.5" cy="10" r="1.5"/><circle cx="8" cy="3.5" r="1.5"/><path d="M2.5 3.5v5M8 5c0 2.5-5.5 1.5-5.5 3.5"/></g>`,
})
const diamond = (color: string): Piece => ({
  width: 12,
  svg: (x, y) => `<path transform="translate(${x.toFixed(1)} ${y + 5.5})" d="M4.5 0L9 4.5L4.5 9L0 4.5Z" fill="${color}"/>`,
})
const clock = (color: string): Piece => ({
  width: 12,
  svg: (x, y) => `<g transform="translate(${x.toFixed(1)} ${y + 5.5})"><circle cx="4.5" cy="4.5" r="4" fill="none" stroke="${color}"/><circle cx="4.5" cy="4.5" r="1.3" fill="${color}"/></g>`,
})

export const levelColor = (pct: number) => (pct >= 80 ? RED : pct >= 50 ? YELLOW : GREEN)

/** Five cells; no colour given means the per-cell green to yellow to red gradient. */
const cells = (pct: number, color: string | null): Piece => ({
  width: 5 * 8,
  svg: (x, y) => {
    const filled = Math.min(5, Math.round((pct / 100) * 5))
    let out = ''
    for (let i = 0; i < 5; i++) {
      const t = i / 4
      const ramp = t < 0.5 ? `rgb(${Math.round(510 * t)},200,0)` : `rgb(255,${Math.round(200 * (1 - (t - 0.5) * 2))},0)`
      out += `<rect x="${(x + i * 8).toFixed(1)}" y="${y + 5}" width="7" height="10" rx="1" fill="${i < filled ? (color ?? ramp) : DIM}"${i < filled ? '' : ' opacity="0.45"'}/>`
    }
    return out
  },
})

export const short = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1000 ? `${(n / 1000).toFixed(1)}k` : `${n}`)

export const countdown = (at: number, now: number) => {
  const s = Math.floor((at - now) / 1000)
  if (s <= 0) return 'now'
  const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60)
  return d > 0 ? `${d}d${h}h` : h > 0 ? `${h}h${m}m` : `${m}m`
}

/** claude-opus-5-6 reads "Opus 5.6"; an id of another shape stays as it is. */
export const modelName = (id: string) => {
  const m = /claude-([a-z]+)-(\d+)(?:-(\d{1,2}))?(?!\d)/.exec(id)
  return m ? `${m[1]![0]!.toUpperCase()}${m[1]!.slice(1)} ${m[2]}${m[3] ? `.${m[3]}` : ''}` : id
}

const widthOf = (ps: Piece[]) => ps.reduce((w, p) => w + p.width, 0)
const paint = (ps: Piece[], x: number, y: number) => {
  let out = ''
  for (const p of ps) {
    out += p.svg(x, y)
    x += p.width
  }
  return out
}

/** A run of pills joined by powerline arrows, the two ends rounded. */
const pills = (list: { fill: string; pieces: Piece[] }[], x: number, y: number) => {
  let back = '', front = ''
  list.forEach((p, i) => {
    const w = widthOf(p.pieces) + (i === 0 ? 20 : 22)
    const isFirst = i === 0, isLast = i === list.length - 1
    const left = isFirst ? `M${x + 10} ${y}` : `M${x} ${y}`
    const right = isLast
      ? `H${x + w - 10}a10 10 0 0 1 0 ${H}`
      : `H${x + w}l7 ${H / 2}l-7 ${H / 2}`
    const close = isFirst ? `H${x + 10}a10 10 0 0 1 0 -${H}Z` : `H${x}Z`
    back = `<path d="${left}${right}${close}" fill="${p.fill}"/>${back}` // earlier pills on top, so arrows overlap
    front += paint(p.pieces, x + (isFirst ? 10 : 12), y)
    x += w
  })
  return { svg: back + front, end: x }
}

export const statusIcon = (b: Bar, isWorking: boolean) =>
  b.status === 'waiting' ? '⏳' : b.status === 'busy' || isWorking ? '🏃' : '🪹'

const segments = (b: Bar): Piece[][] => {
  const out: Piece[][] = []
  if (b.percent !== null) {
    const p = Math.round(b.percent)
    out.push([emoji(p >= 90 ? '🚨' : p >= 70 ? '🔥' : p >= 20 ? '⚡' : '🟢'), space(2), cells(p, null), space(5), text(`${p}%`, TEXT)])
  }
  if (b.tokensIn !== null) {
    const seg = [text(`↑${short(b.tokensIn)}`, CYAN)]
    if (b.step) {
      seg.push(
        text(` ↓${short(b.step.out)}`, CYAN),
        text(' cr:', DIM), text(short(b.step.cacheRead), TEXT),
        text(' cw:', DIM), text(short(b.step.cacheWrite), TEXT),
      )
    }
    out.push(seg)
  }
  out.push([text(`+${b.added}`, GREEN), text(` -${b.removed}`, RED)])
  for (const [kind, label] of [['five_hour', '5h'], ['seven_day', '7d']] as const) {
    const l = b.limits.find(x => x.kind === kind)
    if (!l) continue
    const p = Math.round(l.percent), c = levelColor(p)
    const seg = [text(`${label} `, TEXT), cells(p, c), space(5), text(`${p}%`, c)]
    if (l.resetsAt !== null) seg.push(space(6), clock(DIM), text(countdown(l.resetsAt, b.now), DIM))
    out.push(seg)
  }
  return out
}

export const costText = (b: Bar) => (b.usd === null ? null : `${b.limits.length > 0 ? '~' : ''}$${b.usd.toFixed(2)}`)

export const draw = (b: Bar, isWorking: boolean, maxWidth: number) => {
  let svg = '', right = 0, y = 0

  const top = [{ fill: BLUE, pieces: [text(cut(b.project, 40), DARK)] }]
  if (b.git) top.push({ fill: YELLOW, pieces: [branchIcon(DARK), text(`${cut(b.git.branch, 40)}${b.git.flags}`, DARK)] })
  if (b.model) top.push({ fill: PURPLE, pieces: [diamond(DARK), text(`${modelName(b.model)}${b.effort ? ` · ${b.effort}` : ''}`, DARK)] })
  const line1 = pills(top, 24, y)
  svg += emoji(statusIcon(b, isWorking)).svg(2, y) + line1.svg
  right = line1.end
  y += H + GAP

  // Line 2, wrapped onto more strips where the window is too narrow for one.
  const cost = costText(b)
  const costWidth = cost === null ? 0 : cost.length * CH + 24
  const rows: Piece[][] = [[]]
  for (const seg of segments(b)) {
    const row = rows[rows.length - 1]!
    if (row.length > 0 && widthOf(row) + SEG_GAP + widthOf(seg) + 20 > maxWidth - costWidth) rows.push([...seg])
    else row.push(...(row.length > 0 ? [space(SEG_GAP)] : []), ...seg)
  }
  rows.forEach((pieces, i) => {
    const list = [{ fill: STRIP, pieces }]
    if (i === rows.length - 1 && cost !== null) list.push({ fill: RED, pieces: [text(cost, DARK)] })
    const line = pills(list, 0, y)
    svg += line.svg
    right = Math.max(right, line.end)
    y += H + GAP
  })

  const width = Math.ceil(right) + 2, height = y - GAP
  return {
    width,
    height,
    source: `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" font-family="Consolas,ui-monospace,Menlo,monospace" font-size="12">${svg}</svg>`,
  }
}

export const describe = (b: Bar, isWorking: boolean) =>
  [
    b.status === 'waiting' ? 'waiting for you' : b.status === 'busy' || isWorking ? 'running' : 'idle',
    b.project,
    b.git && `${b.git.branch}${b.git.flags}`,
    b.model && `${modelName(b.model)}${b.effort ? ` ${b.effort}` : ''}`,
    b.percent !== null && `context ${Math.round(b.percent)}%`,
    `+${b.added} -${b.removed} lines`,
    ...b.limits.map(l => `${l.kind.replace('_', ' ')} ${Math.round(l.percent)}%`),
    costText(b),
  ].filter(Boolean).join(', ')
