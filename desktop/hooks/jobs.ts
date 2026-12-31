// Which background tasks are still going. The session itself reads idle while
// only a background command runs, so the bar keeps its own list.

type Task = { id: string; type: string; status: string }

/** Agents are left out: the session's own status already counts those. */
const OWN = ['subagent', 'teammate']

/** The tasks named at the end of a turn that are still running. */
export const running = (tasks: readonly Task[] | undefined) =>
  (tasks ?? []).filter(t => !OWN.includes(t.type) && (t.status === 'running' || t.status === 'pending')).map(t => t.id)

/** The id of the task a tool call put in the background, if it did. */
export const startedBy = (tool: string, result: unknown) => {
  const r = result as { backgroundTaskId?: unknown; taskId?: unknown } | undefined
  const id = r?.backgroundTaskId ?? (tool === 'Monitor' ? r?.taskId : undefined)
  return typeof id === 'string' && id !== '' ? id : null
}

/** The tasks that these transcript lines do not report as ended. */
export const without = (ids: string[], lines: string) => {
  const ended = new Set([...lines.matchAll(/<task-id>([^<]+)<\/task-id>(?:(?!<\/task-notification>).)*?<status>/g)].map(m => m[1]))
  return ids.filter(id => !ended.has(id))
}
