// Reads everything in my-hq/, asks the connectors what they see, and puts it together as one HQ.
import { existsSync, readFileSync, readdirSync, statSync, openSync, readSync, closeSync, appendFileSync } from 'node:fs'
import { homedir } from 'node:os'
import path from 'node:path'
import { model, slug } from '../web/model.js'
import { countNotes } from './notes.mjs'

const ROOT = path.join(import.meta.dirname, '..')
export const DIR = process.env.AGENT_HQ_DIR || path.join(ROOT, 'my-hq')
export const home = p => String(p).replace(/^~(?=$|\/|\\)/, homedir())
export const tilde = p => (p.startsWith(homedir()) ? '~' + p.slice(homedir().length) : p)
export const CONNECTORS = readdirSync(path.join(ROOT, 'connectors'))
  .filter(f => f.endsWith('.mjs') && !f.startsWith('hook-'))
  .map(f => f.slice(0, -4))
const LISTS = ['units', 'agents', 'runs', 'goals', 'journal', 'reviews', 'memory', 'machines', 'ai', 'asks']

// "Unexpected token at position 812" helps nobody. Say the line.
function readJson(file) {
  const text = readFileSync(file, 'utf8')
  try {
    return JSON.parse(text)
  } catch (e) {
    const pos = +(e.message.match(/position (\d+)/)?.[1] ?? text.length),
      line = text.slice(0, pos).split('\n').length
    throw Error(
      `${path.basename(file)} can't be read. Look near line ${line}. The usual causes are a missing comma, one comma too many, or a missing quote.`,
    )
  }
}

// hq.json is the main file. Any other .json file in the folder is added to it, so two agents never have to share a file.
function readFolder(problems) {
  const hq = {},
    files = existsSync(DIR)
      ? readdirSync(DIR)
          .filter(f => f.endsWith('.json'))
          .sort((a, b) => (b === 'hq.json') - (a === 'hq.json') || a.localeCompare(b))
      : []
  for (const f of files)
    try {
      const part = readJson(path.join(DIR, f))
      if (part === null || typeof part !== 'object' || Array.isArray(part)) {
        problems.push(`${f} should start with { and end with }.`)
        continue
      }
      for (const [k, v] of Object.entries(part))
        hq[k] = LISTS.includes(k) && Array.isArray(hq[k]) && Array.isArray(v) ? [...hq[k], ...v] : (hq[k] ?? v)
    } catch (e) {
      problems.push(e.message)
    }
  return { hq, files }
}

// runs.jsonl: one line per run, or one line when it starts and one when it ends, matched by "id".
function readRuns(problems) {
  const file = path.join(DIR, 'runs.jsonl')
  if (!existsSync(file)) return []
  const size = statSync(file).size,
    take = Math.min(size, 3e6),
    buffer = Buffer.alloc(take),
    fd = openSync(file, 'r')
  readSync(fd, buffer, 0, take, size - take)
  closeSync(fd)
  const lines = buffer.toString('utf8').split('\n')
  if (take < size) lines.shift()
  const runs = [],
    open = new Map()
  let bad = 0
  for (const line of lines) {
    if (!line.trim()) continue
    let r
    try {
      r = JSON.parse(line)
    } catch {
      bad++
      continue
    }
    const first = r.id && open.get(r.id)
    if (first) {
      if (r.end) first.end = r.end
      if (r.ok !== undefined) first.ok = r.ok
      continue
    }
    if (r.agent && r.start) {
      runs.push(r)
      if (r.id) open.set(r.id, r)
    }
  }
  if (bad) problems.push(`runs.jsonl has ${bad} line${bad > 1 ? 's' : ''} that can't be read. Each line should be one { } on its own.`)
  return runs
}

const loaded = new Map()
export async function ask(name, options, problems) {
  if (!CONNECTORS.includes(name)) {
    problems.push(`There is no connector called "${name}". You have: ${CONNECTORS.join(', ')}.`)
    return {}
  }
  try {
    const c = loaded.get(name) || (await import(`../connectors/${name}.mjs`)).default
    loaded.set(name, c)
    return (await c(options === true || !options ? {} : options)) || {}
  } catch (e) {
    problems.push(`The ${name} connector stopped: ${e.message}`)
    return {}
  }
}

// The AI left graph needs history. When a number changes, it gets written down here.
function rememberAi(ai) {
  const file = path.join(DIR, 'ai-history.jsonl'),
    old = existsSync(file)
      ? readFileSync(file, 'utf8')
          .split('\n')
          .slice(-6000)
          .flatMap(l => {
            try {
              return [JSON.parse(l)]
            } catch {
              return []
            }
          })
      : []
  for (const p of ai) {
    if (!p || typeof p !== 'object' || typeof p.left !== 'number' || !p.name) continue
    const mine = old.filter(h => h.name === p.name),
      last = mine.at(-1),
      t = Date.now()
    if (!last || last.left !== p.left || t - last.t > 36e5) {
      const row = { t, name: p.name, left: p.left }
      try {
        appendFileSync(file, JSON.stringify(row) + '\n')
      } catch {}
      mine.push(row)
    }
    p.history = [...(p.history || []), ...mine.map(h => [h.t, h.left])]
  }
}

export async function load({ remember = false } = {}) {
  const problems = [],
    { hq, files } = readFolder(problems)
  hq.runs = [...(Array.isArray(hq.runs) ? hq.runs : []), ...readRuns(problems)]
  const agents = Array.isArray(hq.agents)
    ? hq.agents.map(a => (typeof a === 'string' ? { name: a } : a)).filter(a => a && typeof a === 'object')
    : hq.agents
      ? hq.agents
      : []
  const mine = Array.isArray(agents) ? agents : [],
    everything = !mine.length,
    found = [],
    alias = new Map()
  const ignore = new Set((Array.isArray(hq.ignore) ? hq.ignore : []).map(String)),
    connect =
      hq.connect && typeof hq.connect === 'object'
        ? Array.isArray(hq.connect)
          ? Object.fromEntries(hq.connect.map(c => [c, true]))
          : hq.connect
        : {}

  for (const [name, options] of Object.entries(connect)) {
    if (options === false) continue
    const got = await ask(name, options, problems)
    for (const a of got.agents || []) {
      const from = `${name}:${a.id}`
      if (ignore.has(from)) continue
      // Same agent if your file says so with "from", or if the id is the same. What you wrote always wins.
      const own = mine.find(m => m.from === from) || mine.find(m => !m.from && slug(m.id || m.name) === a.id)
      if (own) {
        for (const [k, v] of Object.entries(a)) if (own[k] === undefined && k !== 'id') own[k] = v
        alias.set(from, slug(own.id || own.name))
      } else if (everything || got.always) {
        mine.push({ ...a })
        alias.set(from, a.id)
      } else found.push({ name: a.name, from })
    }
    for (const part of ['runs', 'machines', 'memory', 'ai']) if (got[part]) hq[part] = [...(Array.isArray(hq[part]) ? hq[part] : []), ...got[part]]
    problems.push(...(got.problems || []))
  }
  if (Array.isArray(agents)) hq.agents = mine
  // Runs and machine jobs may use the connector's name for an agent.
  const real = id => alias.get(id) || id
  hq.runs = hq.runs.filter(r => r && !(String(r.agent).includes(':') && !alias.has(r.agent))).map(r => ({ ...r, agent: real(r.agent) }))
  if (Array.isArray(hq.machines))
    hq.machines = hq.machines
      .map(m =>
        Array.isArray(m?.jobs)
          ? { ...m, jobs: m.jobs.filter(j => !String(j?.agent).includes(':') || alias.has(j.agent)).map(j => ({ ...j, agent: real(j.agent) })) }
          : m,
      )
      .filter(m => !(m?.auto && !m.jobs?.length))
      .map(m => {
        if (m) delete m.auto
        return m
      })
  if (Array.isArray(hq.memory)) hq.memory = hq.memory.map(m => (m?.folder ? countNotes(m, problems) : m))
  if (remember && Array.isArray(hq.ai)) rememberAi(hq.ai)
  const memoryFolders = new Map((Array.isArray(hq.memory) ? hq.memory : []).filter(m => m?.folder).map(m => [m.name, m.folder]))
  const out = model(hq)
  out.problems.unshift(...problems)
  out.state.found = found
  return { ...out, files, memoryFolders }
}
