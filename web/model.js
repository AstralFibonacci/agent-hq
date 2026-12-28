// Turns the data format in docs/DATA.md into what the screen draws, and says in plain words what is wrong with it.
// The demo page and the local server both use this file, so they always agree.
import { nextCron, parseCron, sayCron } from './cron.js'

export const SHAPES = ['leads', 'builds', 'judges', 'ships', 'answers', 'watches']
export const TABS = ['today', 'goals', 'agents', 'memory', 'machines']
export const COLORS = ['#4c7dff', '#f2588f', '#d07a1e', '#1fa97a', '#8b6cff', '#22a7bd', '#b8962a', '#d9574f']
const ROLES = ['chief', 'commander', 'pod lead', 'worker']
const STATUS = ['ok', 'working', 'paused', 'failing', 'retrying', 'always on']
const MACHINES = ['laptop', 'desktop', 'mini', 'phone', 'server']
const HOUR = 36e5,
  DAY = 24 * HOUR

// Every name you can use, by section. Anything else gets a "did you mean".
const FIELDS = {
  hq: [
    'name',
    'you',
    'tabs',
    'units',
    'agents',
    'runs',
    'goals',
    'vision',
    'journal',
    'reviews',
    'memory',
    'machines',
    'ai',
    'asks',
    'connect',
    'ignore',
  ],
  units: ['id', 'name', 'color', 'about'],
  agents: [
    'id',
    'name',
    'job',
    'about',
    'role',
    'reportsTo',
    'unit',
    'pod',
    'shape',
    'ai',
    'model',
    'schedule',
    'next',
    'status',
    'tools',
    'file',
    'link',
    'report',
    'from',
  ],
  runs: ['id', 'agent', 'start', 'end', 'ok'],
  goals: [
    'id',
    'level',
    'title',
    'unit',
    'owner',
    'team',
    'pod',
    'feeds',
    'start',
    'now',
    'target',
    'measure',
    'route',
    'limit',
    'newRouteIf',
    'period',
    'status',
    'setBy',
    'setAt',
    'steps',
  ],
  journal: ['at', 'agent', 'unit', 'goal', 'text'],
  reviews: ['level', 'period', 'unit', 'well', 'bad', 'learned', 'next'],
  memory: ['name', 'unit', 'notes', 'updated', 'folder', 'group', 'titles'],
  machines: ['name', 'kind', 'about', 'ok', 'status', 'jobs'],
  ai: ['name', 'left', 'resets', 'color', 'at', 'history'],
  asks: ['title', 'text', 'agent', 'at'],
}
const WORDS = {
  units: 'unit',
  agents: 'agent',
  runs: 'run',
  goals: 'goal',
  journal: 'journal entry',
  reviews: 'review',
  memory: 'memory group',
  machines: 'machine',
  ai: 'AI plan',
  asks: 'question',
}

export const slug = s =>
  String(s ?? '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
const isObject = v => v !== null && typeof v === 'object' && !Array.isArray(v)
const list = v => (Array.isArray(v) ? v : [])
const time = v => (v === undefined || v === null || v === '' ? null : typeof v === 'number' ? (v < 1e11 ? v * 1000 : v) : Date.parse(v))
const isoDay = t => {
  const d = new Date(t)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
const monday = t => {
  const d = new Date(t)
  d.setHours(12, 0, 0, 0)
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7))
  return isoDay(d)
}

function distance(a, b) {
  const row = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    let last = i - 1
    row[0] = i
    for (let j = 1; j <= b.length; j++) {
      const keep = row[j]
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, last + (a[i - 1] === b[j - 1] ? 0 : 1))
      last = keep
    }
  }
  return row[b.length]
}
function closest(word, options) {
  const w = String(word).toLowerCase()
  const best = [...options].map(o => [distance(w, String(o).toLowerCase()), o]).sort((a, b) => a[0] - b[0])[0]
  return best && best[0] <= Math.max(2, Math.floor(w.length / 3)) ? ` Did you mean "${best[1]}"?` : ''
}

// Takes anything, gives back something safe to draw plus a list of plain sentences about what was wrong.
export function clean(raw) {
  const problems = [],
    say = s => problems.push(s)
  if (!isObject(raw)) {
    say('The file should start with { and hold a list called "agents".')
    raw = {}
  }
  const hq = {}
  for (const key of Object.keys(raw))
    if (!FIELDS.hq.includes(key) && key[0] !== '_') say(`"${key}" isn't a part of the format, so it was skipped.${closest(key, FIELDS.hq)}`)
  for (const key of ['name', 'you'])
    if (raw[key] !== undefined) {
      if (typeof raw[key] === 'string') hq[key] = raw[key].slice(0, 40)
      else say(`"${key}" should be text in quotes.`)
    }

  for (const part of Object.keys(WORDS)) {
    hq[part] = []
    if (raw[part] === undefined) continue
    if (!Array.isArray(raw[part])) {
      say(`"${part}" should be a list, inside [ and ].`)
      continue
    }
    const known = FIELDS[part],
      word = WORDS[part],
      told = new Set()
    raw[part].forEach((item, i) => {
      if (part === 'agents' && typeof item === 'string') item = { name: item }
      if (!isObject(item)) return say(`${word} number ${i + 1} should be written inside { and }.`)
      const label = item.name || item.title || item.id,
        who = label ? `The ${word} "${label}"` : `The ${word} at place ${i + 1}`
      for (const key of Object.keys(item))
        if (!known.includes(key) && key[0] !== '_' && !told.has(key)) {
          told.add(key)
          say(`${who} has "${key}", which isn't a field I know, so it was skipped.${closest(key, known)}`)
        }
      hq[part].push({ ...item, who })
    })
  }

  const need = (part, field) => {
    hq[part] = hq[part].filter(x => {
      const ok = typeof x[field] === 'string' && x[field].trim()
      if (!ok) say(`${x.who} needs a "${field}".`)
      return ok
    })
  }
  need('units', 'name')
  need('agents', 'name')
  need('goals', 'title')
  need('memory', 'name')
  need('machines', 'name')
  need('ai', 'name')
  need('asks', 'title')
  need('journal', 'text')
  const pick = (x, field, options) => {
    if (x[field] === undefined) return
    const v = String(x[field]).toLowerCase()
    if (options.includes(v)) x[field] = v
    else {
      say(`${x.who} has ${field} "${x[field]}". It can be: ${options.join(', ')}.${closest(v, options)}`)
      delete x[field]
    }
  }
  const moment = (x, field) => {
    if (x[field] === undefined || x[field] === null) return
    const t = time(x[field])
    if (Number.isFinite(t)) x[field] = t
    else {
      say(`${x.who} has ${field} "${x[field]}", which isn't a date. Write it like 2027-01-31T09:00.`)
      delete x[field]
    }
  }
  const number = (x, field) => {
    if (x[field] === undefined || x[field] === null) return
    const v = typeof x[field] === 'string' ? +x[field].replace(/[$,%\s]/g, '') : x[field]
    if (Number.isFinite(v)) x[field] = v
    else {
      say(`${x.who} has ${field} "${x[field]}", which isn't a number.`)
      delete x[field]
    }
  }
  const text = (x, ...fields) => {
    for (const f of fields)
      if (x[f] !== undefined && x[f] !== null && typeof x[f] !== 'string') {
        if (typeof x[f] === 'number') x[f] = String(x[f])
        else {
          say(`${x.who} should have text in quotes for "${f}".`)
          delete x[f]
        }
      }
  }
  const texts = (x, field) => {
    if (x[field] === undefined) return
    if (typeof x[field] === 'string') x[field] = [x[field]]
    if (!Array.isArray(x[field])) {
      say(`${x.who} should have a list for "${field}".`)
      delete x[field]
    } else x[field] = x[field].filter(v => typeof v === 'string')
  }

  // Units
  const ids = new Set()
  hq.units = hq.units.filter(u => {
    text(u, 'id', 'about', 'color')
    u.id = slug(u.id || u.name)
    if (ids.has(u.id)) {
      say(`Two units share the id "${u.id}". The second one was skipped.`)
      return false
    }
    ids.add(u.id)
    if (u.color && !/^#[0-9a-f]{6}$/i.test(u.color)) {
      say(`${u.who} has color "${u.color}". Write colors like #4c7dff.`)
      delete u.color
    }
    return true
  })

  // Agents
  const seen = new Map()
  hq.agents = hq.agents.filter(a => {
    text(a, 'id', 'job', 'about', 'reportsTo', 'unit', 'pod', 'model', 'schedule', 'file', 'link', 'from')
    texts(a, 'tools')
    a.id = slug(a.id || a.name)
    if (!a.id) {
      say(`${a.who} needs an "id" made of plain letters or numbers.`)
      return false
    }
    if (seen.has(a.id)) {
      say(`Two agents share the id "${a.id}". Give one of them another "id". The second one was skipped.`)
      return false
    }
    pick(a, 'role', ROLES)
    pick(a, 'shape', SHAPES)
    pick(a, 'status', STATUS)
    moment(a, 'next')
    if (a.ai !== undefined && a.ai !== false && typeof a.ai !== 'string') {
      say(`${a.who} should have the name of its AI in quotes, or false for a plain script.`)
      delete a.ai
    }
    if (a.link && !/^https?:\/\//.test(a.link)) {
      say(`${a.who} has a link that doesn't start with http.`)
      delete a.link
    }
    if (a.report !== undefined) {
      if (typeof a.report === 'string') a.report = { text: a.report }
      if (!isObject(a.report) || typeof a.report.text !== 'string') {
        say(`${a.who} has a report without "text".`)
        delete a.report
      } else {
        a.report = { ...a.report, who: a.who }
        moment(a.report, 'at')
      }
    }
    seen.set(a.id, a)
    return true
  })
  const chiefs = hq.agents.filter(a => a.role === 'chief')
  chiefs.slice(1).forEach(a => {
    say(`There is more than one chief. ${a.who} is shown as a worker.`)
    a.role = 'worker'
  })
  const named = new Map(hq.agents.map(a => [a.name.toLowerCase(), a.id]))
  const agentId = v => {
    const s = slug(v)
    return seen.has(s) ? s : named.get(String(v).toLowerCase()) || null
  }
  for (const a of hq.agents)
    if (a.reportsTo) {
      const boss = agentId(a.reportsTo)
      if (!boss) {
        say(`${a.who} reports to "${a.reportsTo}", but no agent has that id.${closest(a.reportsTo, seen.keys())}`)
        delete a.reportsTo
      } else if (boss === a.id) {
        say(`${a.who} reports to itself.`)
        delete a.reportsTo
      } else a.reportsTo = boss
    } else delete a.reportsTo
  for (const a of hq.agents) {
    const trail = new Set([a.id])
    let at = a
    while (at.reportsTo) {
      if (trail.has(at.reportsTo)) {
        say(`${at.who} is part of a loop: following who it reports to leads back to itself.`)
        delete at.reportsTo
        break
      }
      trail.add(at.reportsTo)
      at = seen.get(at.reportsTo)
    }
  }
  const unitId = (v, x) => {
    const s = slug(v),
      hit = hq.units.find(u => u.id === s || slug(u.name) === s)
    if (hit) return hit.id
    const near = closest(
      s,
      hq.units.map(u => u.id),
    )
    if (near) say(`${x.who} is in unit "${v}", which isn't in "units".${near}`)
    hq.units.push({ id: s, name: String(v) })
    return s
  }
  for (const a of hq.agents) if (a.unit) a.unit = unitId(a.unit, a)

  // Everything that points at an agent
  const knows = (x, field) => {
    if (!x[field]) return
    const id = agentId(x[field])
    if (id) x[field] = id
    else {
      say(`${x.who} names the agent "${x[field]}", but no agent has that id.${closest(x[field], seen.keys())}`)
      delete x[field]
    }
  }
  const stray = new Set()
  hq.runs = hq.runs.filter(r => {
    const id = agentId(r.agent)
    if (!id) {
      if (r.agent && !stray.has(r.agent)) {
        stray.add(r.agent)
        if (!String(r.agent).includes(':')) say(`Some runs belong to "${r.agent}", but no agent has that id.${closest(r.agent, seen.keys())}`)
      }
      return false
    }
    r.agent = id
    r.start = time(r.start)
    r.end = time(r.end)
    if (!Number.isFinite(r.start)) {
      if (!stray.has('start')) {
        stray.add('start')
        say('Some runs have no start time. Write it like 2027-01-31T09:00.')
      }
      return false
    }
    if (!Number.isFinite(r.end)) r.end = null
    return true
  })
  const goalIds = new Set()
  hq.goals.forEach((g, i) => {
    text(g, 'id', 'pod', 'measure', 'route', 'limit', 'newRouteIf', 'setBy', 'feeds', 'unit')
    g.id = slug(g.id) || `goal-${i + 1}`
    while (goalIds.has(g.id)) g.id += '-2'
    goalIds.add(g.id)
    g.level === undefined && (g.level = 'week')
    pick(g, 'level', ['week', 'month', 'year'])
    g.level ||= 'week'
    pick(g, 'status', ['on', 'stopped'])
    knows(g, 'owner')
    texts(g, 'team')
    g.team = list(g.team)
      .filter(t => {
        const id = agentId(t)
        if (!id) say(`${g.who} has "${t}" on its team, but no agent has that id.${closest(t, seen.keys())}`)
        return id
      })
      .map(agentId)
    for (const f of ['start', 'now', 'target']) number(g, f)
    moment(g, 'setAt')
    if (g.unit) g.unit = unitId(g.unit, g)
    g.steps = list(g.steps).filter(s => isObject(s) && Number.isFinite(+s.value))
  })
  hq.goals.forEach(g => {
    if (g.feeds && !goalIds.has(slug(g.feeds))) {
      say(`${g.who} feeds "${g.feeds}", but no goal has that id.${closest(g.feeds, goalIds)}`)
      delete g.feeds
    } else if (g.feeds) g.feeds = slug(g.feeds)
  })
  hq.journal = hq.journal.filter(j => {
    moment(j, 'at')
    knows(j, 'agent')
    if (j.unit) j.unit = unitId(j.unit, j)
    if (!j.at) say(`${j.who} needs an "at" time.`)
    return j.at
  })
  hq.reviews.forEach(r => {
    pick(r, 'level', ['week', 'month', 'year'])
    r.level ||= 'week'
    if (r.unit) r.unit = unitId(r.unit, r)
    for (const f of ['well', 'bad', 'learned', 'next']) {
      texts(r, f)
      r[f] ||= []
    }
  })
  hq.memory.forEach(m => {
    number(m, 'notes')
    moment(m, 'updated')
    text(m, 'folder', 'group')
    if (m.unit) m.unit = unitId(m.unit, m)
    m.notes = Math.max(0, Math.round(m.notes || 0))
  })
  hq.memory = hq.memory.filter(m => m.notes > 0 || m.folder)
  hq.machines.forEach(m => {
    pick(m, 'kind', MACHINES)
    text(m, 'about', 'status')
    m.jobs = list(m.jobs)
      .filter(isObject)
      .filter(j => j.name)
      .map(j => ({ ...j, who: `The job "${j.name}"` }))
    m.jobs.forEach(j => knows(j, 'agent'))
  })
  hq.ai = hq.ai.filter(p => {
    number(p, 'left')
    moment(p, 'resets')
    moment(p, 'at')
    if (p.color && !/^#[0-9a-f]{6}$/i.test(p.color)) delete p.color
    if (p.left === undefined || p.left === null) {
      say(`${p.who} needs "left", a number from 0 to 100.`)
      return false
    }
    p.left = Math.max(0, Math.min(100, Math.round(p.left)))
    p.history = list(p.history)
      .filter(h => Array.isArray(h) && h.length > 1)
      .map(([t, v]) => [time(t), +v])
      .filter(h => Number.isFinite(h[0]) && Number.isFinite(h[1]))
    return true
  })
  hq.asks.forEach(a => {
    knows(a, 'agent')
    text(a, 'text')
    moment(a, 'at')
  })

  const v = raw.vision
  if (v !== undefined && !isObject(v)) say('"vision" should be written inside { and }.')
  const pairs = x =>
    list(x)
      .map(p => (Array.isArray(p) ? [String(p[0] ?? ''), String(p[1] ?? '')] : [String(p), '']))
      .filter(p => p[0])
  hq.vision =
    isObject(v) && (v.title || list(v.text).length || pairs(v.beliefs).length || pairs(v.steps).length)
      ? {
          title: String(v.title || ''),
          text: typeof v.text === 'string' ? [v.text] : list(v.text).map(String),
          beliefs: pairs(v.beliefs),
          steps: pairs(v.steps),
          line: String(v.line || ''),
        }
      : null
  hq.tabs = TABS
  if (raw.tabs !== undefined) {
    const t = list(raw.tabs).map(x => String(x).toLowerCase())
    t.filter(x => !TABS.includes(x)).forEach(x => say(`There is no tab called "${x}".${closest(x, TABS)}`))
    const ok = [...new Set(t.filter(x => TABS.includes(x)))]
    if (ok.length) hq.tabs = ok
  }
  if (!hq.agents.length) say('There are no agents yet. Add at least one to "agents".')
  return { hq, problems }
}

// Which way an agent works decides its shape. "shape" in your file always wins over this guess.
function guessShape(a) {
  const t = `${a.name} ${a.job || ''}`.toLowerCase()
  const rules = [
    ['judges', /review|judge|audit|research|scout|critic|test|qa\b|score|analy|strateg|find/],
    ['answers', /inbox|repl|support|answer|triage|remind|question|comment|chat/],
    ['watches', /monitor|watch|track|sync|guard|backup|alert|check|log|memory|books|ledger|report|stock/],
    ['builds', /build|make|writ|design|code|develop|edit|draft|fix|creat|note/],
  ]
  return SHAPES.indexOf(rules.find(r => r[1].test(t))?.[0] || 'ships')
}

export function model(raw, now = Date.now()) {
  const { hq, problems } = clean(raw)
  const by = new Map(hq.agents.map(a => [a.id, a])),
    kids = new Map()
  for (const a of hq.agents) if (a.reportsTo) kids.set(a.reportsTo, [...(kids.get(a.reportsTo) || []), a])
  const chief = hq.agents.find(a => a.role === 'chief') || hq.agents.find(a => !a.role && /^chief(-of-staff)?$/.test(a.id))
  const units = hq.units.map((u, i) => ({ ...u, color: u.color || COLORS[i % COLORS.length] }))
  const addUnit = (id, name) => {
    if (!units.some(u => u.id === id)) units.push({ id, name, color: COLORS[units.length % COLORS.length] })
    return id
  }

  // Where each agent sits. Its own "unit" and "pod" win, then whoever it reports to.
  const isCommander = a => a.role === 'commander' || (!a.role && a !== chief && kids.has(a.id) && (!a.reportsTo || a.reportsTo === chief?.id))
  const unitOf = a => {
    if (a.unit) return a.unit
    if (isCommander(a)) {
      const n = a.name.replace(/\s*commander$/i, '') || a.name
      return (a.unit = addUnit(slug(n), n))
    }
    const boss = by.get(a.reportsTo)
    return (a.unit = boss && boss !== chief ? unitOf(boss) : addUnit('agents', units.length ? 'Everything else' : 'Agents'))
  }
  const podOf = a => {
    if (a.pod) return a.pod
    if (isCommander(a)) return null
    if (a.role === 'pod lead') return a.name
    const boss = by.get(a.reportsTo)
    return boss && boss !== chief && !isCommander(boss) ? podOf(boss) : null
  }
  for (const a of hq.agents)
    if (a !== chief) {
      a.unit = unitOf(a)
      a.pod = podOf(a)
    }

  const runsOf = new Map(hq.agents.map(a => [a.id, []]))
  for (const r of hq.runs) if (r.start <= now + HOUR) runsOf.get(r.agent).push(r)
  runsOf.forEach(v => v.sort((a, b) => a.start - b.start))
  const node = (a, lane, kind) => {
    const runs = runsOf.get(a.id) || [],
      open = runs.at(-1)?.end === null && now - runs.at(-1).start < 6 * HOUR,
      done = runs.filter(r => r.end !== null || now - r.start >= 6 * HOUR)
    const failed = done.at(-1)?.ok === false,
      twice = failed && done.at(-2)?.ok === false,
      cron = a.schedule && parseCron(a.schedule)
    const week = Array(7).fill(0)
    for (const r of runs) {
      const d = Math.floor((now - r.start) / DAY)
      if (d >= 0 && d < 7) week[6 - d]++
    }
    const state =
      a.status === 'paused'
        ? 'off'
        : a.status === 'failing' || (!a.status && twice)
          ? 'broken'
          : a.status === 'retrying' || (!a.status && failed)
            ? 'retrying'
            : 'ok'
    return {
      id: a.id,
      name: a.name,
      job: a.job || '',
      about: a.about || '',
      lane,
      group: a.pod || null,
      kind,
      lead: a.role === 'pod lead',
      shape: kind !== 'worker' ? 0 : a.shape ? SHAPES.indexOf(a.shape) : a.role === 'pod lead' ? 0 : guessShape(a),
      cadence: cron ? sayCron(a.schedule) : a.schedule || '',
      next: state === 'off' ? null : a.next && a.next > now ? a.next : cron ? nextCron(a.schedule, now) : null,
      last: runs.at(-1)?.start || null,
      ai: a.ai === false ? 'No AI' : a.ai || null,
      model: a.model || '',
      tools: list(a.tools),
      file: a.file || '',
      link: a.link || '',
      report: a.report ? { at: a.report.at || null, text: a.report.text.slice(0, 20000) } : null,
      running: a.status === 'working' || open,
      always: a.status === 'always on',
      state,
      week,
    }
  }
  const nodes = [chief ? node(chief, 'Top', 'chief') : { ...node({ id: 'you', name: hq.you || 'You' }, 'Top', 'you') }],
    lanes = {}
  if (!chief && by.has('you')) nodes[0].id = 'you-at-the-top'
  for (const u of units) {
    const team = hq.agents.filter(a => a !== chief && a.unit === u.id)
    if (!team.length) continue
    const head = team.find(a => a.role === 'commander') || team.filter(isCommander)[0],
      pods = [...new Set(team.filter(a => a !== head).map(a => a.pod))].sort((a, b) => (a === null) - (b === null))
    const headNode = head ? node(head, u.id, 'commander') : { ...node({ id: `desk-${u.id}`, name: u.name }, u.id, 'desk') }
    lanes[u.id] = { label: u.name, color: u.color, about: u.about || '', head: headNode.id }
    nodes.push(headNode)
    for (const p of pods)
      for (const a of team.filter(a => a !== head && a.pod === p).sort((a, b) => (b.role === 'pod lead') - (a.role === 'pod lead')))
        nodes.push(node(a, u.id, 'worker'))
  }

  const laneOf = new Map(nodes.map(n => [n.id, n.lane])),
    all = hq.runs.filter(r => r.start <= now + HOUR).sort((a, b) => a.start - b.start)
  const endOf = r => r.end ?? (now - r.start < 6 * HOUR ? now : r.start + 6e4)
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(now)
    d.setHours(12, 0, 0, 0)
    d.setDate(d.getDate() - 6 + i)
    return { date: isoDay(d), ok: 0, failed: 0 }
  })
  for (const r of all) {
    const d = days.find(d => d.date === isoDay(r.start))
    if (d) d[r.ok === false ? 'failed' : 'ok']++
  }
  const soon = nodes
    .filter(n => n.next && n.next < now + 4 * DAY)
    .map(n => ({ t: n.next, node: n.id, lane: n.lane, name: n.name }))
    .sort((a, b) => a.t - b.t)
  const failed = all
    .filter(r => r.ok === false && isoDay(r.start) === isoDay(now))
    .map(r => ({
      node: r.agent,
      name: by.get(r.agent).name,
      t: r.start,
      fixed: all.some(q => q.agent === r.agent && q.start > r.start && q.ok !== false),
    }))

  const unitName = id => units.find(u => u.id === id)?.name
  const today = { week: monday(now), month: isoDay(now).slice(0, 7), year: isoDay(now).slice(0, 4) }
  const period = (level, p) => {
    if (!p) return today[level]
    const s = String(p)
    if (level === 'week') {
      const t = Date.parse(s.length === 10 ? s + 'T12:00' : s)
      return Number.isFinite(t) ? monday(t) : today.week
    }
    return s.slice(0, level === 'month' ? 7 : 4)
  }
  const laneFor = x => (x.unit && lanes[x.unit] ? x.unit : laneOf.get(x.owner || x.agent) || 'Top')
  const goals = {
    vision: hq.vision,
    now: today,
    goals: hq.goals.map(g => {
      const lane = laneFor(g)
      return {
        ...g,
        who: undefined,
        lane,
        owner: g.owner || lanes[lane]?.head || nodes[0].id,
        period: period(g.level, g.period),
        now: g.now ?? null,
        target: g.target ?? null,
        start: g.start ?? null,
        status: g.status || 'on',
      }
    }),
    journal: hq.journal
      .map(j => ({
        t: j.at,
        lane: laneFor(j),
        agent: j.agent || lanes[laneFor(j)]?.head || nodes[0].id,
        goal: j.goal ? slug(j.goal) : null,
        text: j.text,
      }))
      .sort((a, b) => a.t - b.t),
    reviews: hq.reviews.map(r => ({ ...r, who: undefined, lane: laneFor(r), period: period(r.level, r.period) })),
  }

  const state = {
    at: now,
    name: hq.name || 'Agent HQ',
    you: hq.you || '',
    tabs: hq.tabs,
    lanes,
    nodes,
    soon,
    days,
    failed,
    problems,
    runs: all.filter(r => r.start > now - 40 * HOUR).map(r => [r.agent, r.start, Math.max(r.start, endOf(r)), r.ok === false ? 1 : 0]),
    anyRuns: all.length > 0,
    memory: hq.memory
      .filter(m => m.notes > 0)
      .map(m => ({
        name: m.name,
        source: m.group || '',
        lane: m.unit && lanes[m.unit] ? m.unit : 'Top',
        n: Math.min(m.notes, 20000),
        t: m.updated || now,
      })),
    machines: hq.machines.map(({ who, ...m }) => ({ ...m, jobs: m.jobs.map(({ who, ...j }) => j) })),
    capacity: hq.ai.map(p => ({ name: p.name, left: p.left, reset: p.resets || null, color: p.color || null })),
    history: Object.fromEntries(
      hq.ai.map(p => [p.name, p.history.map(([t, v]) => [Math.round(t / 1000), v, p.resets ? Math.round(p.resets / 1000) : 0])]),
    ),
    asks: hq.asks.map(a => ({ title: a.title, text: a.text || '', node: a.agent || null })),
  }
  // Changes when the chart itself changes, so an open page knows to redraw everything.
  state.sig = JSON.stringify([
    state.name,
    state.you,
    state.tabs,
    lanes,
    nodes.map(n => [n.id, n.name, n.job, n.lane, n.group, n.shape, n.tools.length, n.kind]),
    state.memory.map(m => [m.name, m.lane, m.n]),
  ])
  return { state, goals, problems }
}
