export type Git = { branch: string; flags: string; ahead: number; behind: number }
export type Limit = { kind: string; percent: number; resetsAt: number | null }

export type Bar = {
  status: 'busy' | 'waiting' | 'idle'
  /** Background commands, monitors and workflows still running. */
  jobs: string[]
  /** How far the transcript had got when `jobs` was last known right. */
  mark: number
  project: string
  git: Git | null
  model: string
  effort: string | null
  percent: number | null
  tokensIn: number | null
  step: { input: number; out: number; cacheRead: number; cacheWrite: number } | null
  added: number
  removed: number
  limits: Limit[]
  usd: number | null
  startedAt: number | null
  cacheExpires: number | null
  turns: number
  now: number
}

export type Look = {
  theme: string
  mode: string
  font: string
  shape: string
  size: string
  meter: string
  icons: string
  /** Hex colours that replace the theme's; '' keeps the theme's. */
  colors: Record<'project' | 'git' | 'model' | 'cost' | 'strip' | 'text', string>
  /** Emojis that replace the usual ones; '' keeps the usual one. */
  emoji: Record<'running' | 'waiting' | 'idle' | 'low' | 'mid' | 'high' | 'full', string>
  show: Record<string, boolean>
}

declare module 'claude-code' {
  interface PluginState {
    'ndr-statusline': { bar: Shaped<Bar>; settings: Shaped<Look> }
  }
}
