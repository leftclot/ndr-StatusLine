export type Theme = {
  strip: string; text: string; dim: string
  project: string; git: string; model: string; cost: string
  good: string; warn: string; bad: string; info: string
  /** Text on a coloured pill: whichever of the two reads better is used. */
  ink: [dark: string, light: string]
  /** Low, middle and full colours of the context meter; good, warn, bad when absent. */
  ramp?: [string, string, string]
}

export const THEMES: Record<string, { name: string; dark: Theme; light: Theme }> = {
  'tokyo-night': {
    name: 'Tokyo Night',
    dark: { strip: '#292e42', text: '#c0caf5', dim: '#565f89', project: '#7aa2f7', git: '#e0af68', model: '#bb9af7', cost: '#f7768e', good: '#9ece6a', warn: '#e0af68', bad: '#f7768e', info: '#7dcfff', ink: ['#1a1b26', '#c0caf5'], ramp: ['#00c800', '#ffc800', '#ff0000'] },
    light: { strip: '#d5d9e8', text: '#343b58', dim: '#6a7096', project: '#2e5fc7', git: '#e0af68', model: '#7847bd', cost: '#b82a47', good: '#40691f', warn: '#8a5a12', bad: '#b82a47', info: '#0f6a86', ink: ['#1a1b26', '#ffffff'] },
  },
  mono: {
    name: 'Mono',
    dark: { strip: '#2f2f2f', text: '#ededed', dim: '#9a9a9a', project: '#f0f0f0', git: '#c8c8c8', model: '#a3a3a3', cost: '#ffffff', good: '#d6d6d6', warn: '#ffd479', bad: '#ff8080', info: '#ffffff', ink: ['#161616', '#ffffff'] },
    light: { strip: '#e4e4e4', text: '#1c1c1c', dim: '#6b6b6b', project: '#1c1c1c', git: '#4a4a4a', model: '#757575', cost: '#000000', good: '#3a3a3a', warn: '#8a5a00', bad: '#b3261e', info: '#000000', ink: ['#161616', '#ffffff'] },
  },
  claude: {
    name: 'Claude',
    dark: { strip: '#30302e', text: '#faf9f5', dim: '#b0aea5', project: '#d97757', git: '#faf9f5', model: '#b0aea5', cost: '#6a9bcc', good: '#9caf7c', warn: '#e3b087', bad: '#ec7f5e', info: '#e8e6dc', ink: ['#141413', '#faf9f5'] },
    light: { strip: '#e8e6dc', text: '#141413', dim: '#6f6d66', project: '#d97757', git: '#141413', model: '#b0aea5', cost: '#6a9bcc', good: '#59683f', warn: '#96551f', bad: '#b4472a', info: '#30302e', ink: ['#141413', '#faf9f5'] },
  },
  neon: {
    name: 'Neon',
    dark: { strip: '#0d0d12', text: '#f5f5ff', dim: '#8a8aa3', project: '#c6ff00', git: '#00f0ff', model: '#ff2bd6', cost: '#ffe600', good: '#39ff14', warn: '#ffe600', bad: '#ff3b5c', info: '#00f0ff', ink: ['#08080c', '#ffffff'] },
    light: { strip: '#ececf6', text: '#14141f', dim: '#66667d', project: '#b4f000', git: '#00d9f0', model: '#f01fc4', cost: '#ffd900', good: '#1b7a00', warn: '#866200', bad: '#d1003a', info: '#00718c', ink: ['#08080c', '#ffffff'] },
  },
  forest: {
    name: 'Forest',
    dark: { strip: '#18261d', text: '#e9edc9', dim: '#8fa382', project: '#1f6f50', git: '#a3b18a', model: '#3a5a40', cost: '#bc6c25', good: '#a7c957', warn: '#dda15e', bad: '#ef7b55', info: '#ccd5ae', ink: ['#0d1a12', '#fefae0'] },
    light: { strip: '#e4e8d0', text: '#243324', dim: '#647458', project: '#1f6f50', git: '#a3b18a', model: '#3a5a40', cost: '#a8591a', good: '#3f6b1f', warn: '#8a5312', bad: '#a83a1c', info: '#2f5d46', ink: ['#0d1a12', '#fefae0'] },
  },
}

const rgb = (h: string) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)) as [number, number, number]
const light = (h: string) => {
  const [r, g, b] = rgb(h).map(v => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)) as [number, number, number]
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
export const contrast = (a: string, b: string) => {
  const [hi, lo] = [light(a), light(b)].sort((x, y) => y - x) as [number, number]
  return (hi + 0.05) / (lo + 0.05)
}
export const inkOn = (fill: string, [dark, pale]: [string, string]) => (contrast(fill, dark) >= contrast(fill, pale) ? dark : pale)

/** A colour as bare text on the app's own background: moved towards black or white until it reads. */
export const readable = (color: string, isLight: boolean) => {
  let c = color
  for (let i = 0; i < 12 && contrast(c, isLight ? '#faf9f5' : '#262624') < 4; i++)
    c = `#${rgb(c).map(v => Math.round(isLight ? v * 0.88 : v + (255 - v) * 0.12).toString(16).padStart(2, '0')).join('')}`
  return c
}

/** The colour at t (0 to 1) along low, middle, full. */
export const rampAt = (t: Theme, at: number) => {
  const stops = t.ramp ?? [t.good, t.warn, t.bad]
  const [a, b, k] = at < 0.5 ? [stops[0], stops[1], at * 2] : [stops[1], stops[2], (at - 0.5) * 2]
  const from = rgb(a), to = rgb(b)
  return `rgb(${from.map((v, i) => Math.round(v + (to[i]! - v) * k)).join(',')})`
}
