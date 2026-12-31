export type Git = { branch: string; flags: string }
export type Limit = { kind: string; percent: number; resetsAt: number | null }

export type Bar = {
  status: 'busy' | 'waiting' | 'idle'
  project: string
  git: Git | null
  model: string
  effort: string | null
  percent: number | null
  tokensIn: number | null
  step: { out: number; cacheRead: number; cacheWrite: number } | null
  added: number
  removed: number
  limits: Limit[]
  usd: number | null
  now: number
}

declare module 'claude-code' {
  interface PluginState {
    'ndr-statusline': { bar: Bar }
  }
}
