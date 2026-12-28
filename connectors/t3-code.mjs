// T3 Code: your scheduled tasks and when they ran. Opens T3's own database read-only.
// It asks for titles, schedules and run times. It never asks for prompts, messages or errors.
//
//   "connect": { "t3-code": true }
//
// Needs Node 22.13 or newer, which is when Node learned to read this kind of database.
import { existsSync } from 'node:fs'
import { home } from '../server/load.mjs'
import { slug } from '../web/model.js'

const AI = { claudeAgent: 'Claude', codex: 'Codex', antigravity: 'Gemini', grok: 'Grok', opencode: 'OpenCode', cursor: 'Cursor' }
const json = s => {
  try {
    return JSON.parse(s) || {}
  } catch {
    return {}
  }
}
const every = ms =>
  ms % 36e5 ? `Every ${Math.round(ms / 6e4)} minutes` : ms === 36e5 ? 'Every hour' : ms === 864e5 ? 'Every day' : `Every ${ms / 36e5} hours`
function schedule(s) {
  if (s.type === 'interval') return every(s.everyMs)
  if (s.type === 'fixed_time') {
    const [h, m] = String(s.timeOfDay).split(':')
    return `${+m || 0} ${+h || 0} * * ${s.weekdays?.length && s.weekdays.length < 7 ? s.weekdays.join(',') : '*'}`
  }
  return { once: 'Once', webhook: 'When something calls it' }[s.type]
}

export default async function t3Code({ db = '~/.t3/userdata/statev2.sqlite', days = 7 } = {}) {
  const file = home(db)
  if (!existsSync(file)) return { problems: [`The t3-code connector can't find ${db}. Is T3 Code installed?`] }
  let sqlite
  try {
    sqlite = await import('node:sqlite')
  } catch {
    return { problems: [`The t3-code connector needs Node 22.13 or newer. You have ${process.versions.node}.`] }
  }
  const base = new sqlite.DatabaseSync(file, { readOnly: true })
  try {
    const tasks = base
      .prepare(
        'select task_id, title, enabled, schedule_json, model_selection_json, thread_id, next_run_at, last_run_at, last_run_status from scheduled_tasks order by title',
      )
      .all()
    const history = base.prepare(
      "select status, requested_at, completed_at from orchestration_v2_projection_runs where thread_id = ? and requested_at >= ? and status in ('completed', 'failed', 'running') order by requested_at",
    )
    const agents = [],
      runs = [],
      ids = new Set(),
      since = new Date(Date.now() - days * 864e5).toISOString()
    for (const t of tasks) {
      const when = json(t.schedule_json)
      if (when.type === 'once') continue
      let id = slug(t.title)
      for (let n = 2; ids.has(id); n++) id = `${slug(t.title)}-${n}`
      ids.add(id)
      const pick = json(t.model_selection_json),
        ai = pick.provider || pick.instanceId
      agents.push({
        id,
        name: t.title.slice(0, 40),
        schedule: schedule(when),
        next: (t.enabled && t.next_run_at) || undefined,
        status: t.enabled ? undefined : 'paused',
        ai: AI[ai] || ai || undefined,
        model: pick.model || undefined,
      })
      const own = t.thread_id ? history.all(t.thread_id, since) : []
      for (const r of own) runs.push({ agent: `t3-code:${id}`, start: r.requested_at, end: r.completed_at || undefined, ok: r.status !== 'failed' })
      if (!own.length && t.last_run_at)
        runs.push({ agent: `t3-code:${id}`, start: t.last_run_at, end: t.last_run_at, ok: t.last_run_status !== 'failed' })
    }
    return { agents, runs }
  } finally {
    base.close()
  }
}
