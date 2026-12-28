// Scheduled jobs on this computer: your crontab, and on a Mac the launchd jobs in ~/Library/LaunchAgents.
// Commands can hold passwords, so they are never shown or passed on. You only get a name, a schedule and
// whether the last run worked.
//
//   "connect": { "schedules": true }
//
// A comment right above a crontab line becomes that job's name.
import { execFile } from 'node:child_process'
import { existsSync, readdirSync } from 'node:fs'
import path from 'node:path'
import { home } from '../server/load.mjs'
import { titleCase } from '../server/frontmatter.mjs'
import { slug } from '../web/model.js'
import { sayCron } from '../web/cron.js'

const run = (cmd, args) =>
  new Promise(ok => {
    // No crontab on this computer, or not allowed to read it: carry on with what is left.
    try {
      execFile(cmd, args, { timeout: 8000, maxBuffer: 5e6 }, (e, out) => ok(e ? '' : out))
    } catch {
      ok('')
    }
  })
const SHELLS = /^(node|python[\d.]*|bash|sh|zsh|env|npx|bun|deno|ruby|perl|php|nice|caffeinate|exec|time|cd|source|\.)$/

// "/usr/bin/node ~/jobs/stock-check.mjs --key abc" becomes "stock-check".
function nameOf(command) {
  for (const word of command
    .split(/&&|;|\|/)
    .at(-1)
    .trim()
    .split(/\s+/)
    .concat(command.split(/\s+/))) {
    if (!word || word.startsWith('-') || word.includes('=') || word.includes('://')) continue
    const base = path.basename(word).replace(/\.\w+$/, '')
    if (/^[\w-]{2,40}$/.test(base) && !SHELLS.test(base)) return base
  }
  return null
}

async function cron() {
  const jobs = []
  let comment = null
  for (const line of (await run('crontab', ['-l'])).split('\n').map(l => l.trim())) {
    if (line.startsWith('#')) {
      comment = line.replace(/^#+\s*/, '')
      continue
    }
    const m = line.match(/^(@\w+|(?:\S+\s+){4}\S+)\s+(.+)$/)
    if (!m || /^\w+\s*=/.test(line)) {
      comment = null
      continue
    }
    // A job started through "hq.mjs run <agent> --" already says which agent it is.
    const own = m[2].match(/hq\.mjs\s+run\s+([\w-]+)\s+--/)?.[1],
      name = own || (comment && comment.length < 50 ? comment : nameOf(m[2])) || `Job ${jobs.length + 1}`
    if (sayCron(m[1])) jobs.push({ id: slug(own || nameOf(m[2]) || name), name: titleCase(name), schedule: m[1].replace(/\s+/g, ' ') })
    comment = null
  }
  return jobs
}

const say = i =>
  !i
    ? null
    : i % 86400 === 0
      ? i === 86400
        ? 'Every day'
        : `Every ${i / 86400} days`
      : i % 3600 === 0
        ? i === 3600
          ? 'Every hour'
          : `Every ${i / 3600} hours`
        : `Every ${Math.round(i / 60) || 1} minutes`
const asCron = c => [c.Minute ?? (c.Hour === undefined ? '*' : 0), c.Hour ?? '*', c.Day ?? '*', c.Month ?? '*', c.Weekday ?? '*'].join(' ')

async function launchd() {
  const dir = home('~/Library/LaunchAgents')
  if (process.platform !== 'darwin' || !existsSync(dir)) return []
  const state = new Map(
    (await run('launchctl', ['list']))
      .split('\n')
      .slice(1)
      .map(l => l.split('\t'))
      .filter(l => l[2])
      .map(([pid, exit, label]) => [label, { running: pid !== '-', exit: +exit }]),
  )
  const jobs = await Promise.all(
    readdirSync(dir)
      .filter(f => f.endsWith('.plist'))
      .map(async f => {
        let p
        try {
          p = JSON.parse(await run('plutil', ['-convert', 'json', '-o', '-', path.join(dir, f)]))
        } catch {
          return null
        }
        if (!p.Label) return null
        const now = state.get(p.Label),
          times = [p.StartCalendarInterval || []].flat(),
          name = p.Label.split('.').at(-1)
        return {
          id: slug(name),
          name: titleCase(name),
          schedule:
            times.length === 1
              ? asCron(times[0])
              : times.length
                ? `${times.length} set times`
                : say(p.StartInterval) || (p.KeepAlive ? 'Always on' : 'When you log in'),
          loaded: !!now,
          running: now?.running && !p.KeepAlive,
          always: now?.running && p.KeepAlive,
          ok: now ? now.running || now.exit === 0 : undefined,
        }
      }),
  )
  return jobs.filter(Boolean)
}

export default async function schedules() {
  const jobs = new Map()
  for (const j of [...(await cron()), ...(await launchd())]) {
    let id = j.id
    for (let n = 2; jobs.has(id); n++) id = `${j.id}-${n}`
    jobs.set(id, { ...j, id })
  }
  const all = [...jobs.values()]
  return {
    agents: all.map(j => ({
      id: j.id,
      name: j.name,
      schedule: j.schedule,
      status: j.running ? 'working' : j.always ? 'always on' : j.ok === false ? 'failing' : j.loaded === false ? 'paused' : undefined,
    })),
    machines: [
      {
        name: 'This computer',
        kind: 'laptop',
        about: 'Jobs that start here on a schedule.',
        auto: true,
        jobs: all.map(j => ({ agent: `schedules:${j.id}`, name: j.name, running: j.running, ok: j.ok, note: sayCron(j.schedule) || j.schedule })),
      },
    ],
  }
}
