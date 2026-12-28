import { boot } from './gl.js'
import { goals, LEVELS, busy } from './goals.js'
import { MODE } from './mode.js'
const $ = s => document.querySelector(s),
  $$ = s => [...document.querySelectorAll(s)]
const mk = (h, p) => {
  const t = document.createElement('template')
  t.innerHTML = h.trim()
  const e = t.content.firstElementChild
  p && p.append(e)
  return e
}
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)),
  mix = (a, b, t) => a + (b - a) * t
const MQ = q => matchMedia(q),
  calm = MQ('(prefers-reduced-motion:reduce)'),
  small = MQ('(max-width:820px)'),
  TOUCH = MQ('(pointer:coarse)')

// ---------- where the data comes from ----------
// The demo makes its own made-up data in demo.js. Your HQ asks the small server on your computer.
const DEMO = MODE === 'demo' ? await import('./demo.js') : null
const api = async p => {
  if (DEMO) return DEMO.api(p)
  const q = await fetch('/api/' + p, { cache: 'no-store' }),
    j = await q.json()
  if (!q.ok) throw Error(j.error || 'That did not work')
  return j
}
// When there is nothing to draw yet, say why and keep checking until there is.
async function wall(title, lines) {
  mk(
    `<div id="wall"><section class="over"><h1>${esc(title)}</h1><ul>${lines.map(l => `<li>${esc(l)}</li>`).join('')}</ul><p>Fix the file and this page opens by itself.</p></section></div>`,
    document.body,
  )
  setInterval(async () => {
    try {
      const d = await api('state')
      if (d.nodes.some(n => n.kind === 'worker' || n.kind === 'commander' || n.kind === 'chief')) location.reload()
    } catch {}
  }, 2000)
  return new Promise(() => {})
}
let DATA
try {
  DATA = await api('state')
} catch (e) {
  await wall('Your HQ is not answering', [e.message])
}
if (!DATA.nodes.some(n => n.kind !== 'you' && n.kind !== 'desk')) await wall('Your file needs a fix', DATA.problems)
await Promise.race([document.fonts.load('700 220px "Mona Sans"').catch(() => {}), new Promise(r => setTimeout(r, 1500))])

// ---------- the team ----------
// 'Top' is whoever sits in the middle. Every other lane is one of your units.
const NOTES_ = await api('notes').catch(() => null)
if (NOTES_?.areas.length) DATA.memory = NOTES_.areas // every note, newest first within its area
const HOUR = 36e5
let AT = DATA.at,
  T0 = AT - 24 * HOUR,
  T1 = AT + 10 * HOUR
const N = DATA.nodes,
  BY = new Map(N.map(n => [n.id, n])),
  CHIEF = N[0]
const LANES = Object.keys(DATA.lanes),
  NAME = { Top: CHIEF.name },
  CSS = { Top: 'var(--top)' },
  RGB = { Top: [0.05, 0.06, 0.085] }
for (const l of LANES) {
  const c = DATA.lanes[l].color
  NAME[l] = DATA.lanes[l].label
  CSS[l] = c
  RGB[l] = [1, 3, 5].map(i => Math.pow(parseInt(c.slice(i, i + 2), 16) / 255, 1.12))
}
document.title = DATA.name
$('.brand b').textContent = DATA.name
$('.brand').setAttribute('aria-label', DATA.name + ', back to all agents')
$('.brand .av').dataset.orb = CHIEF.id
$$('.tabs [data-view]').forEach(b => {
  const i = DATA.tabs.indexOf(b.dataset.view)
  b.hidden = i < 0
  b.style.order = i
  b.querySelector('kbd').textContent = i + 1
})
document.body.style.setProperty('--tabs', DATA.tabs.length)
// What each shape means, and its number in shaders.js.
const SHAPES = [
  ['Leads', 0],
  ['Builds', 1],
  ['Judges', 2],
  ['Ships', 3],
  ['Answers', 4],
  ['Watches', 5],
]
const RUNS = new Map(N.map(n => [n.id, []]))
for (const r of DATA.runs) RUNS.get(r[0])?.push(r)
let SOON = DATA.soon
// A unit with many agents gets pages. Small pods share one, big pods get split.
const PODS = {},
  HEAD = l => BY.get(DATA.lanes[l].head)
for (const l of LANES) {
  const team = N.filter(n => n.lane === l && n.id !== DATA.lanes[l].head),
    pages = (PODS[l] = []),
    chunks = []
  for (const g of new Set(team.map(n => n.group))) {
    const a = team.filter(n => n.group === g),
      k = Math.ceil(a.length / 10),
      size = Math.ceil(a.length / k)
    for (let i = 0; i < k; i++) chunks.push([(g || 'Everyone') + (k > 1 ? ' ' + (i + 1) : ''), a.slice(i * size, (i + 1) * size)])
  }
  for (const [name, a] of chunks) {
    const p = pages.at(-1)
    if (p && p.n + a.length <= 7) {
      p.name += ', ' + name
      p.n += a.length
    } else pages.push({ name, n: a.length })
    a.forEach(n => (n.pod = pages.length - 1))
  }
  if (!pages.length) pages.push({ name: '', n: 0 })
}
const shift = ([r, g, b], a) => [clamp(r + a, 0, 1), clamp(g + a * 0.55, 0, 1), clamp(b - a * 0.35, 0, 1)]
N.forEach((n, i) => {
  const j = (((i * 37) % 11) - 5) / 5
  Object.assign(n, { pod: n.pod || 0, head: n.kind !== 'worker', seed: (i * 0.618) % 1 })
  n.rgb = n.lane === 'Top' ? RGB.Top : shift(RGB[n.lane], n.head ? 0 : j * 0.07)
  n.b = {
    n,
    x: 0,
    y: 0,
    z: -400,
    r: 10,
    a: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    vr: 0,
    tx: 0,
    ty: 0,
    tz: 0,
    tr: 10,
    ta: 0,
    wait: 0,
    open: 1,
    run: 0,
    yaw: 0,
    pit: 0,
    hv: 0,
    k: 78 + n.seed * 40,
    sx: 0,
    sy: 0,
    sr: 0,
  }
})
const crew = l => N.filter(n => n.lane === l && !n.head),
  AGENTS = N.filter(n => n.kind !== 'desk' && n.kind !== 'you')
const count = l => AGENTS.filter(n => n.lane === l).length
const load = k => {
    try {
      return localStorage[k]
    } catch {}
  },
  save = (k, v) => {
    try {
      localStorage[k] = v
    } catch {}
  }
const S = {
  view: DATA.tabs.includes('agents') ? 'agents' : DATA.tabs[0],
  lane: null,
  page: 0,
  sel: null,
  hov: null,
  t: null,
  playing: false,
  q: '',
  tint: +(load('hqTint') ?? 0.5),
  sky: null,
  thin: innerWidth < 1240,
  focus: null,
  tab: 'info',
  mq: '',
  hits: null,
  note: null,
  goal: 'week',
}

// ---------- time and state ----------
const fmt = t => new Date(t).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
const day = t => {
  const a = new Date(t),
    b = new Date(AT),
    d = Math.round((new Date(a).setHours(0, 0, 0, 0) - new Date(b).setHours(0, 0, 0, 0)) / 864e5)
  return d === 0 ? '' : d === -1 ? 'yesterday' : d === 1 ? 'tomorrow' : a.toLocaleDateString('en-US', Math.abs(d) < 7 ? { weekday: 'long' } : { month: 'short', day: 'numeric', year: a.getFullYear() === b.getFullYear() ? undefined : 'numeric' })
}
const when = t => (day(t) + ' ' + fmt(t)).trim(),
  When = t => {
    const s = when(t)
    return s[0].toUpperCase() + s.slice(1)
  }
const dur = ms => (ms < 9e4 ? Math.max(1, Math.round(ms / 1e3)) + ' sec' : Math.round(ms / 6e4) + ' min')
const plural = (n, w) => n.toLocaleString('en-US') + ' ' + w + (n === 1 ? '' : 's')
const cache = { t: -1, s: new Set() }
function working(t = S.t) {
  if (t === null) return (cache.now ||= new Set(N.filter(n => n.running).map(n => n.id)))
  if (cache.t === t) return cache.s
  const s = new Set()
  for (const [id, a, b] of DATA.runs) if (a <= t && t <= Math.max(b, a + 5 * 6e4)) s.add(id)
  if (t > AT) for (const x of SOON) if (Math.abs(t - x.t) < 9 * 6e4) s.add(x.node)
  cache.t = t
  return (cache.s = s)
}
function status(n) {
  if (working().has(n.id)) return S.t === null ? 'Working' : S.t > AT ? 'Due to run' : 'Working'
  if (n.state === 'broken') return 'Broken'
  if (n.state === 'retrying') return 'Retrying'
  if (n.always) return 'Always on'
  if (n.state === 'off') return 'Paused'
  if (n.kind === 'desk') return 'No commander yet'
  if (n.kind === 'you') return 'At the top'
  if (S.t !== null && S.t < AT) {
    const p = RUNS.get(n.id)
      .filter(r => r[1] <= S.t)
      .at(-1)
    return p ? 'Ran ' + when(p[1]) : n.last && n.last < S.t ? 'Ran ' + when(n.last) : 'Asleep'
  }
  if (n.last) return 'Ran ' + when(n.last)
  return n.next ? 'Next ' + when(n.next) : 'Ready'
}
const shape = n => SHAPES[n.shape][0]
const team = AGENTS.length,
  asleep = () => AGENTS.filter(n => n.state === 'off').length,
  bad = () => N.filter(n => n.state === 'broken' || n.state === 'retrying')

// ---------- renderer ----------
const canvas = $('#gl')
let G = null
try {
  G = boot(canvas)
} catch (e) {
  console.error(e)
}
if (!G) document.body.classList.add('nogl')
// Always the page's own size. innerWidth shrinks when a phone zooms or opens the keyboard, and the glass would leave its buttons.
const room = () => [canvas.clientWidth || innerWidth, canvas.clientHeight || innerHeight]
let scale = Math.min(devicePixelRatio || 1, 2),
  [W, Hh] = room(),
  slow = 0
const fit = () => {
  stir()
  ;[W, Hh] = room()
  G?.size(W, Hh, scale)
  layout(true)
}
const mouse = { x: W * 0.55, y: Hh * 0.4, on: false },
  par = [0, 0]
addEventListener('pointermove', e => {
  mouse.x = e.clientX
  mouse.y = e.clientY
  mouse.on = e.pointerType === 'mouse'
})

// ---------- scene layout ----------
const labels = $('#labels'),
  stage = $('#stage')
let L = { cx: 0, cy: 0, w: 1, h: 1 },
  tags = [],
  arcs = [],
  words = [],
  O = null,
  lastLane = null
const put = (b, x, y, z, r, a, wait = 0) => {
  b.tx = x
  b.ty = y
  b.tz = z
  b.tr = r
  b.ta = a
  b.wait = wait
  if (calm.matches) Object.assign(b, { x, y, z, r, a, vx: 0, vy: 0, vz: 0, vr: 0, wait: 0 })
}
const spawn = (b, x, y, z) => {
  b.x = x
  b.y = y
  b.z = z
  b.vx = b.vy = b.vz = 0
}
// Everything is placed from the drawing's own corner. A phone can push the page up a little, and the two must move together.
let OX = 0,
  OY = 0
const corner = () => {
  const r = canvas.getBoundingClientRect()
  OX = r.left
  OY = r.top
}
const rect = () => {
  corner()
  const r = stage.getBoundingClientRect(),
    x = r.left - OX,
    y = r.top - OY
  return { x, y, w: r.width, h: r.height, cx: x + r.width / 2, cy: y + r.height / 2 }
}

function layout(soft) {
  L = rect()
  const sm = small.matches
  labels.style.clipPath = sm ? '' : `inset(0 ${Math.max(0, W - L.x - L.w - 11)}px 0 ${Math.max(0, L.x - 11)}px)`
  if (S.view !== 'agents') {
    for (const n of N) {
      const b = n.b
      if (n === CHIEF && S.view === 'memory') {
        put(b, M.lx ?? L.cx, M.ly ?? L.cy, 0, M.lr ?? (sm ? 20 : 30), 1)
        continue
      }
      const a = Math.atan2(b.y - L.cy, b.x - L.cx) || 0
      put(b, b.x + Math.cos(a) * 260, b.y + Math.sin(a) * 180, 260, b.r, 0)
    }
    words.forEach(w => (w.ta = 0))
    tags = []
    arcs = []
    O = null
    drawLabels()
    return
  }
  S.lane ? laneLayout(soft) : orbitLayout(soft)
}
const lw = () => clamp(L.w * 0.17, 150, 200)
function orbitLayout(soft) {
  const sm = small.matches,
    R = sm ? Math.min(L.w * 0.43, L.h * 0.31) : Math.min(L.h * 0.44, Math.max(180, L.w / 2 - lw() - 52)),
    cx = L.cx,
    cy = L.cy + (sm ? 0 : 4)
  const fresh = lastLane
  lastLane = null
  words.forEach(w => {
    w.ta = 0
    w.tx = w.x
    w.ts = 1.25
  })
  put(CHIEF.b, cx, cy, 30, sm ? 31 : clamp(R * 0.15, 30, 46), 1)
  const gap = 0.16,
    w = l => Math.max(crew(l).length, 3.2) + (new Set(crew(l).map(n => n.group)).size - 1) * 0.9,
    tot = LANES.reduce((s, l) => s + w(l), 0),
    un = (Math.PI * 2 - gap * LANES.length) / tot
  // Turn the ring until the units split evenly between the two sides that carry their names.
  const mids = LANES.map((l, i) => LANES.slice(0, i).reduce((s, q) => s + w(q) * un + gap, 0) + (w(l) * un) / 2),
    side = sm ? Math.sin : Math.cos
  let a = 0,
    best = -99
  for (let q = 0; q < 48; q++) {
    const s = (q / 48) * Math.PI * 2,
      v = mids.map(m => side(m + s)),
      score = Math.min(...v.map(Math.abs)) - Math.abs(v.filter(x => x > 0).length - v.filter(x => x < 0).length) * 0.5 - (sm ? 0 : v[0] < 0 ? 0.1 : 0)
    if (score > best + 1e-6) {
      best = score
      a = s
    }
  }
  arcs = []
  O = { cx, cy, R, mid: {}, span: {} }
  for (const l of LANES) {
    const span = w(l) * un,
      mid = a + span / 2,
      cr = crew(l)
    O.mid[l] = mid
    O.span[l] = [a, a + span]
    arcs.push([l, a, a + span])
    const h = HEAD(l)
    put(h.b, cx + Math.cos(mid) * R * 0.47, cy + Math.sin(mid) * R * 0.47, 18, sm ? 15 : clamp(R * 0.078, 17, 24), 1)
    h.th = mid
    let u = cr.length < 3.2 ? (3.2 - cr.length) / 2 : 0,
      pg = cr[0]?.group
    cr.forEach((n, i) => {
      if (n.group !== pg) u += 0.9
      pg = n.group
      const th = a + (u + 0.5) * un
      u++
      n.th = th
      const rr = R * (n.state === 'off' ? 0.945 : 1),
        tight = Math.min(1, (un * R) / 27)
      if (n.b.a < 0.05 && !soft) spawn(n.b, cx + Math.cos(th) * R * 1.5, cy + Math.sin(th) * R * 1.5, -300)
      put(
        n.b,
        cx + Math.cos(th) * rr,
        cy + Math.sin(th) * rr,
        0,
        sm ? 6.6 * Math.min(1, (un * R) / 15) : clamp(R * 0.036, 8.5, 12.5) * tight,
        1,
        soft ? 0 : fresh === l ? i * 0.012 : 0.05 + n.seed * 0.16,
      )
    })
    a += span + gap
  }
  tags = []
  drawLabels()
}
function laneLayout(soft) {
  const sm = small.matches,
    l = S.lane,
    dir = S.dir || 0,
    page = crew(l).filter(n => n.pod === S.page),
    n = page.length,
    head = HEAD(l),
    moved = lastLane && lastLane !== l
  O = null
  arcs = []
  lastLane = l
  const X = L.cx,
    Y = L.y + L.h - (sm ? 92 : 118),
    cur = new Set([head, ...page])
  for (const m of N)
    if (!cur.has(m)) {
      const b = m.b
      if (b.a > 0.02 || b.ta > 0) {
        if (dir) put(b, b.x - dir * (L.w * 0.75 + b.z), b.y + 40, 420, b.r * 1.3, 0, m.seed * 0.06)
        else {
          const a = Math.atan2(b.y - L.cy, b.x - L.cx)
          put(b, b.x + Math.cos(a) * 420, b.y + Math.sin(a) * 300, 320, b.r, 0)
        }
      }
    }
  if (moved && dir && !soft) spawn(head.b, X + dir * L.w * 0.8, Y + 30, -500)
  put(head.b, X, Y, 24, sm ? 33 : 42, 1)
  tags = []
  const cols = 3,
    H = Y - L.y - (PODS[l].length > 1 ? 46 : 0),
    wide = Math.min(L.w * 0.42, 520)
  const tight = !sm && n > 5 && L.w / n < 122
  labels.classList.toggle('tight', tight)
  page.forEach((m, i) => {
    let x, y, tx, ty, r
    if (sm) {
      const row = Math.floor(i / cols),
        inRow = Math.min(cols, n - row * cols),
        c = i % cols,
        rows = Math.ceil(n / cols),
        gy = Math.min(112, (H - 96) / Math.max(rows, 1))
      r = Math.min(22, gy * 0.24)
      x = X + (c - (inRow - 1) / 2) * L.w * 0.315
      y = Y - 104 - (rows - 1 - row) * gy - gy * 0.32
      tx = x
      ty = y + r + 34
    } else {
      const sp = n < 2 ? 0 : n < 4 ? 0.95 : n < 6 ? 1.12 : 1.32,
        th = n < 2 ? 0 : (i / (n - 1) - 0.5) * 2 * sp
      const rx = Math.min(wide * 0.74, 380, Math.max(150, (L.w / 2 - 182) / 0.97)),
        ry = clamp(H * 0.4, 150, 250)
      r = n < 6 ? 33 : n < 9 ? 29 : 26
      x = X + Math.sin(th) * rx
      y = Y + 18 - Math.cos(th) * ry
      const up = clamp(H - 92, 210, 460)
      tx = X + Math.sin(th) * wide * 1.06
      ty = Y - 34 - Math.cos(th) * (up - 34) + (Math.abs(th) > 1.15 ? -14 : 0)
      if (tight) {
        const mid = (n - 1) / 2,
          top = L.y + (PODS[l].length > 1 ? 92 : 44)
        ty = top + Math.abs(i - mid) * Math.min(64, (Y - 175 - top) / mid)
      }
    }
    if (!soft && (m.b.a < 0.06 || dir)) spawn(m.b, X + (dir || (i % 2 ? 1 : -1) * 0.4) * L.w * 0.85 + (x - X) * 0.4, y + 90, -620 + i * 30)
    put(m.b, x, y, (i % 2) * 14, r, 1, soft ? 0 : 0.05 + i * 0.035)
    const old = labels.querySelector('.tag[data-id="' + m.id + '"]')
    tags.push({
      n: m,
      tx,
      ty,
      x: old && soft ? old._x : m.b.x,
      y: old && soft ? old._y : m.b.y - 40,
      vx: 0,
      vy: 0,
      a: old && soft ? 1 : 0,
      wait: soft ? 0 : 0.14 + i * 0.035,
    })
  })
  let w = words.find(q => q.lane === l && q.ta)
  words.forEach(q => {
    if (q !== w) {
      q.ta = 0
      q.tx = q.x - dir * L.w * 0.7
      q.ts = 1.3
    }
  })
  const tex = G?.word(NAME[l], '760 236px "Mona Sans"')
  const hh = sm ? 74 : clamp(H * 0.25, 96, 150)
  if (!w) {
    w = { lane: l, x: X + dir * L.w * 0.8, y: 0, s: dir ? 0.8 : 0.7, a: 0 }
    words.push(w)
  }
  Object.assign(w, { tex, tx: X, ty: sm ? Y - 74 : Y - 122, ta: sm ? 0 : 0.8, ts: 1, h: hh * 1.35 })
  if (!w.y) w.y = w.ty
  w.w = tex ? (hh * 1.35 * tex.w) / tex.h : 0
  const mw = Math.min(L.w * 0.5, 520)
  if (w.w > mw) {
    w.h *= mw / w.w
    w.w = mw
  }
  if (calm.matches) {
    w.x = w.tx
    w.s = 1
  }
  drawLabels()
}

// ---------- labels in the scene ----------
let parts = {}
function drawLabels() {
  const keep = new Set(tags.map(t => t.n.id))
  $$('.tag').forEach(e => keep.has(e.dataset.id) || e.remove())
  for (const k in parts) parts[k].remove()
  parts = {}
  $$('.hit,.ml,.hint').forEach(e => e.remove())
  const sm = small.matches
  if (S.view === 'memory') return memLabels()
  if (S.view !== 'agents') return
  const on = S.lane ? [HEAD(S.lane), ...tags.map(t => t.n)] : N
  for (const n of on) {
    const e = mk(`<button class="hit" aria-label="${esc(n.name)}"></button>`, labels)
    n.hit = e
    e.onpointerenter = () => {
      S.hov = n
      if (!S.lane) tip(n)
    }
    e.onpointerleave = () => {
      S.hov = null
      tip()
    }
    e.onfocus = () => {
      S.hov = n
    }
    e.onblur = () => {
      S.hov = null
    }
    e.onclick = () => {
      tip()
      if (!S.lane && n.head && n.lane !== 'Top') go({ lane: n.lane, page: 0 })
      else pick(n)
    }
  }
  if (!S.lane) {
    // Unit names. On a phone they sit in a row above and a row below the ring, on a big screen on the left and right.
    const spots = LANES.map(l => {
      const m = O.mid[l]
      return { l, c: Math.cos(m), s: Math.sin(m) }
    })
    if (sm)
      for (const up of [true, false]) {
        const row = spots.filter(p => p.s < 0 === up).sort((a, b) => a.c - b.c),
          wd = (L.w - 12) / Math.max(2, row.length)
        row.forEach((p, i) => {
          p.w = Math.min(wd - 6, 190)
          p.x = i ? (i === row.length - 1 ? L.x + L.w - 6 - p.w : L.x + 6 + i * wd + (wd - p.w) / 2) : L.x + 6
          p.align = i ? (i === row.length - 1 ? 'right' : 'center') : 'left'
          p.y = up ? Math.max(L.y + 2, O.cy - O.R - 92) : O.cy + O.R + 30
        })
      }
    else
      for (const left of [true, false]) {
        const col = spots.filter(p => p.c < 0 === left).sort((a, b) => a.s - b.s),
          out = O.R + 34,
          lo = L.y + (left ? 150 : 2),
          hi = L.y + L.h - (left ? 72 : 226)
        col.forEach(p => {
          p.y = clamp(O.cy + p.s * out - 38, lo, hi)
        })
        for (let i = 1; i < col.length; i++) col[i].y = Math.max(col[i].y, col[i - 1].y + 82)
        for (let i = col.length - 1, m = Math.max(hi, lo + (col.length - 1) * 82); i >= 0; i--, m -= 82) col[i].y = Math.min(col[i].y, m)
        for (const p of col) {
          const ex = O.cx + p.c * out,
            bx = left ? Math.min(ex - 26, O.cx - O.R * 0.62) : Math.max(ex + 26, O.cx + O.R * 0.62),
            ry = p.y + 34,
            rx = O.cx + (left ? -1 : 1) * Math.sqrt(Math.max(0, (O.R + 24) ** 2 - (ry - O.cy) ** 2))
          p.w = lw()
          p.x = left ? clamp(Math.min(bx, rx - 26) - lw(), L.x + 2, W) : Math.min(L.x + L.w - lw() - 2, Math.max(bx, rx + 26))
          p.align = left ? 'right' : 'left'
          p.lead = [rx, ry, left ? p.x + lw() + 7 : p.x - 9, ry]
        }
      }
    for (const p of spots) {
      const e = (parts[p.l] = mk(
        `<button class="ll"><small>${plural(count(p.l), 'agent')}</small><b>${esc(NAME[p.l])}</b><span></span></button>`,
        labels,
      ))
      e.onclick = () => go({ lane: p.l, page: 0 })
      e._lead = p.lead
      e.style.width = p.w + 'px'
      e.style.textAlign = p.align
      e.style.transform = `translate(${p.x}px,${p.y}px)`
    }
    if (!sm && CHIEF.kind === 'chief') {
      const e = (parts.askc = mk(`<button class="askc">Write to ${esc(CHIEF.name)}</button>`, labels)),
        w = e.offsetWidth / 2 + 22
      let y = O.cy + CHIEF.b.tr * 1.72 + 12
      for (const l of LANES) {
        const b = HEAD(l).b
        if (Math.abs(b.tx - O.cx) < w && b.ty > O.cy && b.ty - b.tr < y + 34 && b.ty + b.tr > y - 4) y = b.ty + b.tr + 10
      }
      e.style.transform = `translate(${O.cx - e.offsetWidth / 2}px,${y}px)`
      e.onclick = () => {
        pick(CHIEF)
        $('#msg')?.focus()
      }
    }
    if (!sm) {
      parts.work = mk('<div id="work" class="glass"></div>', labels)
      parts.work.style.transform = `translate(${L.x}px,${L.y + 6}px)`
      parts.key = mk(`<div class="key">${SHAPES.map(([w, s]) => `<div><i class="av" data-shape="${s}"></i>${w}</div>`).join('')}</div>`, labels)
      parts.key.style.transform = `translate(${L.x + L.w - 86}px,${L.y + L.h - 146}px)`
      if (L.h < 520 || L.w < 860) parts.key.style.display = 'none'
    }
  } else {
    for (const t of tags) {
      let e = labels.querySelector('.tag[data-id="' + t.n.id + '"]')
      if (!e) {
        e = mk(
          `<button class="tag" data-id="${t.n.id}" tabindex="-1" style="--c:${CSS[t.n.lane]}">${sm || !t.n.tools.length ? '' : `<span class="tl">${esc(t.n.tools.slice(0, 2).join(', '))}${t.n.tools.length > 2 ? ' +' + (t.n.tools.length - 2) : ''}</span><span class="rg">${'<i></i>'.repeat(Math.min(3, t.n.tools.length))}</span><span class="st"></span>`}<b>${esc(t.n.name)}${t.n.job ? `<small>${esc(t.n.job)}</small>` : ''}</b></button>`,
          labels,
        )
        e.onpointerenter = () => (S.hov = t.n)
        e.onpointerleave = () => (S.hov = null)
      }
      e.onclick = () => pick(t.n)
      e.classList.toggle('off', t.n.state === 'off')
      t.e = e
      t.w = 0
    }
    const h = HEAD(S.lane),
      i = LANES.indexOf(S.lane),
      Y = h.b.ty
    parts.under = mk(`<div class="under"><b>${esc(h.name)}</b><span></span></div>`, labels)
    parts.under.style.transform = `translate(${L.cx}px,${Y + (sm ? 46 : 68)}px)`
    if (LANES.length > 1)
      for (const d of LANES.length > 2 ? [-1, 1] : [1]) {
        const l = LANES[(i + d + LANES.length) % LANES.length]
        const e = (parts['t' + d] = mk(
          `<button class="glass turn" aria-label="${d < 0 ? 'Previous' : 'Next'}: ${esc(NAME[l])}" style="--c:${CSS[l]}">${d < 0 ? '<svg viewBox="0 0 24 24"><path d="m14.5 5.5-6.5 6.5 6.5 6.5"/></svg>' : ''}<i></i><span>${esc(NAME[l])}</span>${d > 0 ? '<svg viewBox="0 0 24 24"><path d="m9.5 5.5 6.5 6.5-6.5 6.5"/></svg>' : ''}</button>`,
          labels,
        ))
        e.onclick = () => turn(d)
        const w = e.offsetWidth
        e.style.transform = `translate(${d < 0 ? L.x + (sm ? 4 : 0) : L.x + L.w - w - (sm ? 4 : 0)}px,${Y - 23}px)`
      }
    if (PODS[S.lane].length > 1) {
      const e = (parts.pods = mk(
        `<div class="glass seg pods" role="tablist" aria-label="Team">${PODS[S.lane].map((p, k) => `<button role="tab" aria-selected="${k === S.page}">${esc(p.name)}${sm ? '' : ` <span>${crew(S.lane).filter(n => n.pod === k).length}</span>`}</button>`).join('')}</div>`,
        labels,
      ))
      ;[...e.children].forEach((b, k) => (b.onclick = () => go({ page: k, dir: Math.sign(k - S.page) })))
      if (sm) {
        e.style.maxWidth = L.w + 'px'
        e.style.overflowX = 'auto'
        e.style.scrollbarWidth = 'none'
      }
      const w = e.offsetWidth
      e.style.transform = `translate(${L.cx - w / 2}px,${L.y + 2}px)`
    }
    if (!tags.length) {
      parts.none = mk(`<div class="under"><b>One agent runs this whole unit</b><span>${esc(h.tools.join(', '))}</span></div>`, labels)
      parts.none.style.transform = `translate(${L.cx}px,${L.cy - 90}px)`
    }
  }
  panesDirty = true
  say()
}
// Text that depends on the time being shown.
function say() {
  const w = working()
  if (S.view === 'agents') {
    if (!S.lane) {
      for (const l of LANES) {
        const e = parts[l]
        if (!e) continue
        const k = N.filter(n => n.lane === l && w.has(n.id))
        const last = N.filter(n => n.lane === l && n.last).sort((a, b) => b.last - a.last)[0]
        const s = k.length
          ? k.length === 1
            ? k[0].name + (S.t > AT ? ' is due' : ' is working')
            : k.length + ' working'
          : S.t === null && last
            ? (last.head ? 'Ran ' : last.name + ' ran ') + when(last.last)
            : 'Quiet'
        const q = e.lastElementChild
        if (q.textContent !== s) q.textContent = s
      }
      if (parts.work) {
        const ids = [...w].map(i => BY.get(i)).slice(0, 3),
          key = ids.map(n => n.id).join() + (S.t === null) + (S.t > AT) + (ids.length ? '' : DATA.runs.findIndex(q => q[1] > (S.t ?? 0)))
        if (parts.work._k !== key) {
          parts.work._k = key
          const up = S.t !== null && S.t < AT && DATA.runs.find(q => q[1] > S.t),
            nx = up ? { node: up[0], name: BY.get(up[0]).name, t: up[1] } : SOON.find(s => s.t > (S.t ?? AT))
          parts.work.innerHTML = ids.length
            ? `<h3>${S.t > AT ? 'Due now' : S.t === null ? plural(w.size, 'agent') + ' working at ' + fmt(AT) : w.size + ' working'}</h3>` +
              ids
                .map(n => `<button data-a="${n.id}"><b>${esc(n.name)}</b><span>${esc(n === CHIEF ? n.ai || '' : NAME[n.lane])}</span></button>`)
                .join('')
            : `<h3>Nobody is working right now</h3>${nx ? `<button data-a="${nx.node}"><b>${esc(nx.name)} is next</b><span>${When(nx.t)}</span></button>` : ''}`
          parts.work.querySelectorAll('[data-a]').forEach(b => (b.onclick = () => pick(BY.get(b.dataset.a))))
          parts.work._ids = ids
        }
      }
    } else {
      const q = parts.under?.lastElementChild
      if (q) {
        const k = tags.filter(t => w.has(t.n.id))
        const s = k.length
          ? k
              .map(t => t.n.name)
              .slice(0, 2)
              .join(' and ') +
            (k.length > 2 ? ` and ${k.length - 2} more` : '') +
            (k.length > 1 ? ' are' : ' is') +
            (S.t > AT ? ' due' : ' working')
          : plural(count(S.lane), 'agent') + '. ' + DATA.lanes[S.lane].about
        if (q.textContent !== s) q.textContent = s
      }
      for (const t of tags) t.e?.classList.toggle('on', w.has(t.n.id))
    }
  }
  for (const n of N)
    if (n.li) {
      const s = status(n),
        q = n.li.querySelector('small')
      if (q.textContent !== s) {
        q.textContent = s
        q.className = w.has(n.id) ? 'on' : ''
      }
    }
}

// ---------- memory: one dot per note ----------
let base = 0
const MEM = DATA.memory.map((m, i) => {
    const q = { ...m, i, b0: base }
    base += m.n
    return q
  }),
  NL = NOTES_ ? NOTES_.notes.map(([id, title, t, a], i) => ({ id, title, t, a, i })) : [],
  NB = new Map(NL.map(n => [n.id, n])),
  DX = new Float32Array(base),
  DY = new Float32Array(base),
  DZ = new Float32Array(base),
  MK = new Float32Array(base),
  NOTES = MEM.reduce((s, m) => s + m.n, 0),
  M = {
    tilt: 0.98,
    spin: -0.25,
    zoom: 1,
    tz: 1,
    in: 0,
    hov: -1,
    vs: 0,
    hn: -1,
    px: 0,
    py: 0,
    vx: 0,
    vy: 0,
    free: false,
    P: [0, 0, 0],
    tP: [0, 0, 0],
    ts: null,
    tt: null,
    vt: 0,
    sel: -1,
    idle: true,
    lift: 0,
  }
let BALL = false
const NRM = new Float32Array(base * 3),
  RING = 0.86,
  TUBE = 0.1
function flatMem() {
  const big = MEM.reduce((a, b) => (a.n > b.n ? a : b)),
    rest = MEM.filter(m => m !== big).sort((a, b) => b.n - a.n),
    out = []
  rest.forEach((m, i) => {
    m.r = 0.0104 * Math.sqrt(m.n) + 0.018
    const a = i * 2.39996 + 0.5
    m.x = Math.cos(a) * 0.42
    m.y = Math.sin(a) * 0.42
  })
  for (let k = 0; k < 500; k++) {
    for (const a of rest) {
      for (const b of rest)
        if (a !== b) {
          const dx = a.x - b.x,
            dy = a.y - b.y,
            d = Math.hypot(dx, dy) || 1e-3,
            o = a.r + b.r + 0.012 - d
          if (o > 0) {
            a.x += (dx / d) * o * 0.5
            a.y += (dy / d) * o * 0.5
          }
        }
      const d = Math.hypot(a.x, a.y),
        lo = 0.15 + a.r,
        hi = 0.705 - a.r
      const g = d < lo ? lo / d : d > hi ? hi / d : 1 - 0.002
      a.x *= g
      a.y *= g
    }
  }
  const rgb = l => (l === 'Top' ? [0.8, 0.87, 1] : RGB[l].map(v => v * 0.9 + 0.1))
  let left = big.n,
    r = 0.755,
    bi = big.b0
  const step = 0.0207
  while (left > 0) {
    const c = Math.min(left, Math.floor((Math.PI * 2 * r) / step))
    for (let i = 0; i < c; i++) {
      const a = (i / c) * Math.PI * 2 + r * 40,
        h = Math.sin(a * 3 + r * 9) * 0.012
      DX[bi] = Math.cos(a) * r
      DY[bi] = Math.sin(a) * r
      DZ[bi++] = h
      out[bi - 1] = [Math.cos(a) * r, Math.sin(a) * r, h, (i * 0.618 + r * 7) % 1, 0.62, 0.7, 0.86, big.i]
    }
    left -= c
    r += step * 0.94
  }
  big.x = Math.cos(-1.9) * 0.87
  big.y = Math.sin(-1.9) * 0.87
  big.r = 0.12
  M.R = r
  for (const m of rest) {
    const c = rgb(m.lane),
      fresh = clamp(1 - (AT - m.t) / (6 * 864e5), 0, 1)
    for (let i = 0; i < m.n; i++) {
      const q = Math.sqrt((i + 0.5) / m.n),
        a = i * 2.39996,
        rr = q * (m.r - 0.018)
      const h = Math.pow(1 - q * q, 1.6) * (m.h = 0.02 + 0.1 * fresh * Math.sqrt(m.n / 330)),
        w = 0.1 + 0.72 * q,
        k = m.b0 + i
      DX[k] = m.x + Math.cos(a) * rr
      DY[k] = m.y + Math.sin(a) * rr
      DZ[k] = h
      out[k] = [DX[k], DY[k], h, q * 0.8 + ((i * 0.618) % 1) * 0.2, mix(c[0], 0.93, w), mix(c[1], 0.95, w), mix(c[2], 1, w), m.i]
    }
  }
  G?.setDots(new Float32Array(out.flat()))
}
// On a phone the notes fill a real space around the Chief: every area is a ball, the archive is a ring around them all.
// The newest notes sit on the side of the ball that faces out, so they are the first ones you see when you fly there.
function ballMem() {
  const big = MEM.reduce((a, b) => (a.n > b.n ? a : b)),
    rest = MEM.filter(m => m !== big).sort((a, b) => b.n - a.n),
    out = []
  rest.forEach((m, i) => {
    const z = 1 - (2 * (i + 0.5)) / rest.length,
      q = Math.sqrt(1 - z * z),
      a = i * 2.39996 + 0.5
    m.r = Math.max(0.12, 0.0143 * Math.sqrt(m.n))
    m.x = Math.cos(a) * q * 0.7
    m.y = Math.sin(a) * q * 0.7
    m.z = z * 0.7
  })
  for (let k = 0; k < 700; k++)
    for (const a of rest) {
      for (const b of rest)
        if (a !== b) {
          const d = [a.x - b.x, a.y - b.y, a.z - b.z],
            l = Math.hypot(...d) || 1e-3,
            o = a.r + b.r + 0.09 - l
          if (o > 0) {
            const q = (o * 0.5) / l
            a.x += d[0] * q
            a.y += d[1] * q
            a.z += d[2] * q
          }
        }
      const h = Math.hypot(a.x, a.y) || 1e-3,
        e = h - RING,
        t = Math.hypot(e, a.z) || 1e-3,
        o = TUBE + a.r + 0.05 - t
      if (o > 0) {
        const n = (h + (e / t) * o) / h
        a.x *= n
        a.y *= n
        a.z += (a.z / t) * o
      }
      const l = Math.hypot(a.x, a.y, a.z) || 1e-3,
        lo = 0.24 + a.r,
        hi = 1.22 - a.r,
        g = l < lo ? lo / l : l > hi ? hi / l : 1 + (0.72 - l) * 0.004
      a.x *= g
      a.y *= g
      a.z *= g
    }
  const dot = (k, m, i, p, n, c) => {
    DX[k] = p[0]
    DY[k] = p[1]
    DZ[k] = p[2]
    NRM.set(n, k * 3)
    const w = 0.16 + 0.5 * Math.pow(1 - i / m.n, 3)
    out[k] = [...p, (i * 0.618) % 1, mix(c[0], 1, w), mix(c[1], 1, w), mix(c[2], 1, w), m.i]
  }
  for (let i = 0; i < big.n; i++) {
    const a = (i / big.n) * Math.PI * 2,
      b = i * 2.39996,
      n = [Math.cos(a) * Math.cos(b), Math.sin(a) * Math.cos(b), Math.sin(b)]
    dot(big.b0 + i, big, i, [Math.cos(a) * RING + n[0] * TUBE, Math.sin(a) * RING + n[1] * TUBE, n[2] * TUBE], n, [0.5, 0.59, 0.8])
  }
  big.r = 0
  for (const m of rest) {
    const l = Math.hypot(m.x, m.y, m.z),
      u = [m.x / l, m.y / l, m.z / l],
      h = Math.hypot(u[0], u[1]) || 1e-3,
      e = [-u[1] / h, u[0] / h, 0],
      f = [-u[2] * e[1], u[2] * e[0], u[0] * e[1] - u[1] * e[0]],
      c = m.lane === 'Top' ? [0.68, 0.8, 1] : RGB[m.lane]
    for (let i = 0; i < m.n; i++) {
      const t = 1 - (2 * (i + 0.5)) / m.n,
        q = Math.sqrt(1 - t * t),
        a = i * 2.39996,
        x = Math.cos(a) * q,
        y = Math.sin(a) * q,
        n = [0, 1, 2].map(j => u[j] * t + e[j] * x + f[j] * y)
      dot(m.b0 + i, m, i, [m.x + n[0] * m.r, m.y + n[1] * m.r, m.z + n[2] * m.r], n, c)
    }
  }
  G?.setDots(new Float32Array(out.flat()), NRM)
}
const shapeMem = () => {
  if (!MEM.length) return
  BALL = small.matches
  BALL ? ballMem() : flatMem()
}
shapeMem()
small.addEventListener('change', () => {
  shapeMem()
  marks()
  if (S.view === 'memory') {
    letGo()
    memIn()
    focusMem(null)
    drawLabels()
  }
})
// The phone's camera. rot turns a point the way you are looking, unrot turns it back.
const rot = (x, y, z) => {
  const c = Math.cos(M.spin),
    s = Math.sin(M.spin),
    ct = Math.cos(M.tilt),
    st = Math.sin(M.tilt),
    q = s * x + c * y
  return [c * x - s * y, q * ct - z * st, q * st + z * ct]
}
const unrot = (x, y, z) => {
  const c = Math.cos(M.spin),
    s = Math.sin(M.spin),
    ct = Math.cos(M.tilt),
    st = Math.sin(M.tilt),
    q = y * ct + z * st
  return [c * x + s * q, c * q - s * x, z * ct - y * st]
}
const cam = () => 3.6 / M.zoom
const memScale = () => (small.matches ? Math.min(L.w * 0.5, L.h * 0.42) : Math.min(L.w * 0.44, L.h * 0.69)) * M.zoom
const memPt = (x, y, z = 0) => {
  if (BALL) {
    const v = rot(x - M.P[0], y - M.P[1], z - M.P[2]),
      g = cam(),
      k = g - v[2] < 0.08 * g ? 0 : g / (g - v[2]),
      sc = memScale()
    return [M.x + v[0] * sc * k, M.y + v[1] * sc * k, k, v[2]]
  }
  const c = Math.cos(M.spin),
    s = Math.sin(M.spin),
    qx = c * x - s * y,
    qy = s * x + c * y
  const wy = qy * Math.cos(M.tilt) - z * Math.sin(M.tilt) * 1.4,
    wz = qy * Math.sin(M.tilt),
    k = 3.6 / (3.6 - wz),
    sc = memScale()
  return [M.x + qx * sc * k, M.y + wy * sc * k, k]
}
function memLabels() {
  if (!MEM.length) {
    const e = (parts.none = mk(
      `<div class="nomem"><b>No notes connected</b><span>Point it at a folder of markdown notes and every note becomes a dot.</span><button class="gh">Copy the setup prompt</button></div>`,
      labels,
    ))
    e.style.transform = `translate(${L.cx}px,${L.cy + 60}px)`
    e.querySelector('button').onclick = () => copy(PROMPTS.memory)
    return
  }
  for (const m of MEM) {
    const e = (m.e = mk(
      `<button class="ml" style="--c:${m.lane === 'Top' ? 'var(--top)' : CSS[m.lane]}" aria-pressed="${S.focus === m.i}"><i></i>${esc(m.name)}<span>${m.n.toLocaleString('en-US')}</span></button>`,
      labels,
    ))
    e.onpointerenter = q => {
      if (q.pointerType === 'mouse') M.hov = m.i
    }
    e.onpointerleave = () => (M.hov = -1)
    e.onclick = () => focusMem(S.focus === m.i ? null : m.i)
    m.lw = e.offsetWidth
  }
  parts.hint = mk(
    `<div class="hint">${NOTES.toLocaleString('en-US')} notes, one dot each.${TOUCH.matches || small.matches ? ' Drag to look around, pinch to fly in, tap a group to open it.' : (NL.length ? ' Click one to read it.' : '') + ' Drag to turn, scroll to zoom.'}</div>`,
    labels,
  )
  parts.hint.style.transform = `translate(${Math.max(L.x + 6, L.cx - parts.hint.offsetWidth / 2)}px,${L.y + 8}px)`
  if (small.matches) {
    parts.hint.style.whiteSpace = 'normal'
    parts.hint.style.width = L.w - 12 + 'px'
    parts.hint.style.transform = `translate(${L.x + 6}px,${L.y + 6}px)`
  }
}
function focusMem(i, d) {
  if (BALL) return flyTo(i, d)
  S.focus = i
  M.free = false
  M.px = M.py = M.vx = M.vy = 0
  M.tz = i === null ? 1 : MEM[i].r ? clamp(0.3 / MEM[i].r, 1.8, 3.2) : 2
  MEM.forEach(m => m.e?.setAttribute('aria-pressed', i === m.i))
  if (S.view === 'memory') list()
}
// Which dot is under the pointer.
function near(px, py, max, only) {
  if (BALL) return nearBall(px, py, max, only)
  const c = Math.cos(M.spin),
    s = Math.sin(M.spin),
    ct = Math.cos(M.tilt),
    st = Math.sin(M.tilt),
    sc = memScale()
  let b = -1,
    bd = max * max
  for (let i = 0; i < NL.length; i++) {
    const qy = s * DX[i] + c * DY[i],
      wz = qy * st,
      k = (3.6 / (3.6 - wz)) * sc,
      x = M.x + (c * DX[i] - s * DY[i]) * k - px,
      y = M.y + (qy * ct - sway(i) * st * 1.4) * k - py,
      d = x * x + y * y
    if (d < bd) {
      bd = d
      b = i
    }
  }
  return b
}
const sway = i => DZ[i] * (1 + (calm.matches ? 0 : 0.1 * Math.sin(T * 0.6 + DX[i] * 5))),
  at3 = i => memPt(DX[i], DY[i], BALL ? DZ[i] : sway(i))
function marks() {
  const f = S.hits
  for (let i = 0; i < MK.length; i++) MK[i] = f ? (f.has(i) ? 1 : -1) : 0
  const n = S.note && NB.get(S.note.id)
  if (n) {
    for (const id of [...S.note.links, ...S.note.from]) {
      const q = NB.get(id)
      if (q) MK[q.i] = 1.2
    }
    MK[n.i] = 2
  }
  if (M.hn >= 0) MK[M.hn] = 2
  if (BALL && M.sel >= 0) MK[M.sel] = 2
  G?.setMarks(MK)
}
// Moving the disc by hand. One finger turns it, and the spot you touch stays under your finger. Zoomed in, one finger
// moves around instead. Two fingers zoom in right where you pinch. The mouse drags to turn and scrolls to zoom.
const F = new Map(),
  cy0 = () => L.cy + (small.matches ? 0 : 14)
let moved = 0,
  lastMove = 0,
  pinched = false,
  noClick = 0
const hold = () => {
  if (!M.free) {
    M.px = M.x - L.cx
    M.py = M.y - cy0()
    M.free = true
  }
  M.tz = M.zoom
}
const sync = () => {
  const r = (memScale() / M.zoom) * Math.max(0, M.zoom - 0.7),
    v = r * Math.cos(M.tilt)
  M.px = clamp(M.px, -r, r)
  M.py = clamp(M.py, -v, v)
  M.x = L.cx + M.px
  M.y = cy0() + M.py
}
// The names sit under the disc's touch layer, so a tap looks for one itself.
const nameAt = (x, y) =>
  MEM.find(m => {
    if (!m.e || !(+m.e.style.opacity > 0.2)) return
    const r = m.e.getBoundingClientRect()
    return x >= r.left - 4 && x <= r.right + 4 && y >= r.top - 6 && y <= r.bottom + 6
  })
// ---------- memory on a phone: turning, flying and picking ----------
const FADE = Math.PI,
  hub = d => {
    const m = MEM[NL[d]?.a ?? S.focus]
    if (m.r) return [m.x, m.y, m.z]
    const a = Math.atan2(DY[d], DX[d])
    return [Math.cos(a) * RING, Math.sin(a) * RING, 0]
  }
const hubOf = m => (m.r ? [m.x, m.y, m.z] : (a => [Math.cos(a) * RING, Math.sin(a) * RING, 0])(Math.PI / 2 - M.spin)) // the archive ring answers for the part nearest to you
function nearBall(px, py, max, only) {
  const c = Math.cos(M.spin),
    s = Math.sin(M.spin),
    ct = Math.cos(M.tilt),
    st = Math.sin(M.tilt),
    sc = memScale(),
    g = cam(),
    m = only == null ? null : MEM[only]
  let b = -1,
    bd = max * max
  for (let i = m ? m.b0 : 0, e = m ? m.b0 + m.n : NL.length; i < e; i++) {
    const x = DX[i] - M.P[0],
      y = DY[i] - M.P[1],
      z = DZ[i] - M.P[2],
      q = s * x + c * y,
      vx = c * x - s * y,
      vy = q * ct - z * st,
      vz = q * st + z * ct,
      gap = g - vz
    if (gap < 0.1 * g) continue
    const nx = NRM[i * 3],
      ny = NRM[i * 3 + 1],
      nz = NRM[i * 3 + 2],
      nq = s * nx + c * ny
    if (-(c * nx - s * ny) * vx - (nq * ct - nz * st) * vy + (nq * st + nz * ct) * gap < 0) continue // its back is turned
    const k = (sc * g) / gap,
      dx = M.x + vx * k - px,
      dy = M.y + vy * k - py,
      d = dx * dx + dy * dy
    if (d < bd) {
      bd = d
      b = i
    }
  }
  return b
}
// Turn until this direction points at you.
const face = n => {
  const h = Math.hypot(n[0], n[1])
  if (h > 0.04) {
    const a = Math.PI / 2 - Math.atan2(n[1], n[0])
    M.ts = a + Math.round((M.spin - a) / (Math.PI * 2)) * Math.PI * 2
  }
  M.tt = clamp(Math.atan2(h, n[2]), 0.08, Math.PI - 0.08)
  M.vs = M.vt = 0
}
function flyTo(i, d) {
  M.vs = M.vt = 0
  M.ts = M.tt = null
  if (i === null) {
    S.focus = null
    M.sel = -1
    M.tP = [0, 0, 0]
    M.tz = 1
    M.tt = clamp(M.tilt, 0.75, FADE - 0.75)
  } else {
    const m = MEM[i]
    S.focus = i
    M.tz = clamp((m.r ? Math.min(L.w * 0.37, (L.h - 170) * 0.4) / m.r : (L.w * 0.25) / TUBE) / (memScale() / M.zoom), 2, 8.5)
    if (NL.length) choose(d ?? m.b0, true)
    else M.tP = hubOf(m)
  }
  MEM.forEach(m => m.e?.setAttribute('aria-pressed', i === m.i))
  marks()
  peek()
  if (S.view === 'memory') list()
}
function choose(d, turn) {
  M.sel = d
  M.tP = hub(d)
  if (turn) face([NRM[d * 3], NRM[d * 3 + 1], NRM[d * 3 + 2]])
  marks()
  peek()
}
function peek() {
  const p = $('#peek'),
    bk = $('#back'),
    on = BALL && S.view === 'memory' && M.sel >= 0 && NL[M.sel]
  bk.hidden = !(BALL && S.view === 'memory' && (S.focus !== null || M.zoom > 1.4))
  if (p.hidden === !on && !on) return
  p.hidden = !on
  panesDirty = true
  if (!on) return
  const n = NL[M.sel],
    m = MEM[n.a],
    at = n.i - m.b0
  p.style.setProperty('--c', m.lane === 'Top' ? 'var(--top)' : CSS[m.lane])
  p.innerHTML = `<div class="pt"><i></i>${esc(m.name)}<span>${at ? (at + 1).toLocaleString('en-US') + ' of ' + m.n.toLocaleString('en-US') : 'Newest of ' + m.n.toLocaleString('en-US')}</span></div><b>${esc(n.title)}</b><small>${When(n.t)}</small><div class="pa"><button class="rd">Read it</button><button class="ar" aria-label="Newer note"${at ? '' : ' disabled'}><svg viewBox="0 0 24 24"><path d="m14.5 5.5-6.5 6.5 6.5 6.5"/></svg></button><button class="ar" aria-label="Older note"${at < m.n - 1 ? '' : ' disabled'}><svg viewBox="0 0 24 24"><path d="m9.500 5.500 6.500 6.500-6.500 6.500"/></svg></button></div>`
  p.querySelector('.rd').onclick = p.querySelector('b').onclick = () => openNote(n.id)
  const [a, b] = p.querySelectorAll('.ar')
  a.onclick = () => choose(M.sel - 1, true)
  b.onclick = () => choose(M.sel + 1, true)
}
$('#back').onclick = () => flyTo(null)
// Zooming moves you toward the spot between your fingers, in depth too, and that spot stays under them.
const spot = (x, y) => {
  const d = nearBall(x, y, 90, S.focus)
  if (d >= 0) return [DX[d], DY[d], DZ[d]]
  const sc = memScale(),
    v = unrot((x - M.x) / sc, (y - M.y) / sc, 0)
  return M.P.map((p, i) => p + v[i])
}
function zoomAt(A, x, y, k) {
  k = clamp(M.zoom * k, 0.72, 9) / M.zoom
  M.zoom = M.tz = M.zoom * k
  M.P = M.P.map((p, i) => A[i] + (p - A[i]) / k)
  const a = memPt(...A),
    q = memScale() * (a[2] || 1),
    v = unrot((x - a[0]) / q, (y - a[1]) / q, 0),
    l = clamp((M.zoom - 1) * 0.9, 0, 1.05)
  M.P = M.P.map((p, i) => p - v[i])
  const h = Math.hypot(...M.P)
  if (h > l) M.P = M.P.map(p => (p * l) / h)
  M.tP = [...M.P]
  M.ts = M.tt = null
}
function tapBall(x, y) {
  const nm = nameAt(x, y)
  if (nm) return S.focus === nm.i ? flyTo(null) : flyTo(nm.i, nm.r ? undefined : pickRing(x - OX, y - OY))
  x -= OX
  y -= OY
  if (S.focus !== null || M.zoom > 2.2) {
    const d = nearBall(x, y, 30, S.focus)
    if (d >= 0) {
      if (S.focus === null) return flyTo(NL[d].a, d)
      return d === M.sel ? openNote(NL[d].id) : choose(d)
    }
  }
  let b = null,
    bd = 1
  for (const m of MEM)
    if (m.r && m.i !== S.focus) {
      const p = memPt(m.x, m.y, m.z)
      if (!p[2]) continue
      const r = Math.max(24, m.r * memScale() * p[2] + 8),
        d = Math.hypot(p[0] - x, p[1] - y) / r - p[3] * 0.2
      if (Math.hypot(p[0] - x, p[1] - y) < r && d < bd) {
        bd = d
        b = m
      }
    }
  if (b && S.focus === null) return flyTo(b.i)
  const c = CHIEF.b
  if (S.focus !== null) return flyTo(null)
  if (Math.hypot(c.sx - x, c.sy - y) < c.sr + 6) return pick(CHIEF)
  const d = nearBall(x, y, 24)
  if (d >= 0) flyTo(NL[d].a, d)
}
const pickRing = (x, y) => {
  const m = MEM.find(q => !q.r)
  if (!m) return
  const d = nearBall(x, y, 60, m.i)
  return d < 0 ? undefined : d
}
// Start of a visit: a little way back, turning slowly until you touch it.
const memIn = () => {
  M.P = [0, 0, 0]
  M.tP = [0, 0, 0]
  M.ts = M.tt = null
  M.vt = 0
  M.sel = -1
  M.idle = true
  M.lift = 0
  M.lx = M.ly = M.lr = undefined
  if (BALL) {
    // open where no group stands in front of the Chief for the first few seconds
    M.tilt = 1.2
    M.zoom = 0.6
    let bs = -1
    for (let q = 0; q < 63; q++) {
      let w = 9
      for (const d of [0, 0.3, 0.6]) {
        M.spin = q / 10 + d
        for (const m of MEM)
          if (m.r) {
            const v = rot(m.x, m.y, m.z)
            if (v[2] > 0) w = Math.min(w, Math.hypot(v[0], v[1]) - m.r)
          }
      }
      if (w > bs) {
        bs = w
        M.best = q / 10
      }
    }
    M.spin = M.best
  }
  peek()
}
const letGo = () => {
  F.clear()
  stage.classList.remove('drag')
  M.free = false
  M.px = M.py = M.vx = M.vy = M.vs = 0
}
addEventListener('pointerdown', e => {
  if (S.view !== 'memory' || e.button || !(e.target === stage || e.target.closest?.('.ml')) || F.size > 1) return
  F.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY })
  M.vs = M.vt = M.vx = M.vy = 0
  M.idle = false
  M.ts = M.tt = null
  lastMove = e.timeStamp
  if (F.size === 1) {
    moved = 0
    pinched = false
    stage.classList.add('drag')
    if (e.pointerType === 'mouse' && e.target === stage) stage.setPointerCapture(e.pointerId)
  } else {
    moved = 99
    pinched = true
    if (BALL) {
      const [a, b] = [...F.values()]
      M.A = spot((a.x + b.x) / 2 - OX, (a.y + b.y) / 2 - OY)
    } else hold()
    tip()
  }
})
addEventListener('pointermove', e => {
  if (S.view !== 'memory') return
  const f = F.get(e.pointerId)
  if (!f && BALL) return
  if (!f) {
    if (e.target !== stage || e.pointerType !== 'mouse') return
    const nm = nameAt(e.clientX, e.clientY),
      k = nm ? -1 : near(e.clientX, e.clientY, 11)
    M.hov = nm ? nm.i : -1
    if (k !== M.hn) {
      M.hn = k
      marks()
    }
    stage.style.cursor = k < 0 && !nm ? '' : 'pointer'
    if (k >= 0) {
      const n = NL[k]
      tip(`<b>${esc(n.title)}</b><br>${esc(MEM[n.a].name)}, ${when(n.t)}`, e.clientX, e.clientY - 14)
    } else tip()
    return
  }
  if (F.size > 1) {
    const [a, b] = [...F.values()],
      d0 = Math.hypot(a.x - b.x, a.y - b.y),
      mx = (a.x + b.x) / 2,
      my = (a.y + b.y) / 2
    f.x = e.clientX
    f.y = e.clientY
    const d1 = Math.hypot(a.x - b.x, a.y - b.y)
    if (d0 < 12 || d1 < 12) return
    if (BALL) return zoomAt(M.A, (a.x + b.x) / 2 - OX, (a.y + b.y) / 2 - OY, d1 / d0)
    const k = clamp((M.zoom * d1) / d0, 0.75, 7) / M.zoom
    hold()
    M.px = (a.x + b.x) / 2 - L.cx - (mx - L.cx - M.px) * k
    M.py = (a.y + b.y) / 2 - cy0() - (my - cy0() - M.py) * k
    M.zoom = M.tz = M.zoom * k
    return sync()
  }
  if (moved < 6) {
    moved = Math.hypot(e.clientX - f.x0, e.clientY - f.y0)
    if (moved >= 6) {
      f.x = e.clientX
      f.y = e.clientY
      lastMove = e.timeStamp
      tip()
    }
    return
  }
  const x = f.x,
    y = f.y,
    dx = e.clientX - x,
    dy = e.clientY - y,
    dt = Math.max(8, e.timeStamp - lastMove) / 1e3
  f.x = e.clientX
  f.y = e.clientY
  lastMove = e.timeStamp
  if (BALL) {
    if (pinched) return
    const d = -dx / 150,
      g = -dy / 150
    M.spin += d
    M.tilt = clamp(M.tilt + g, 0.08, Math.PI - 0.08)
    M.vs = mix(M.vs, d / dt, 0.4)
    M.vt = mix(M.vt, g / dt, 0.4)
  } else if (e.pointerType === 'mouse') {
    const d = -dx * 0.005
    M.spin += d
    M.vs = mix(M.vs, d / dt, 0.4)
    M.tilt = clamp(M.tilt - dy * 0.004, 0.15, 1.3)
  } else if (M.zoom > 1.15) {
    hold()
    M.px += dx
    M.py += dy
    sync()
    M.vx = mix(M.vx, dx / dt, 0.4)
    M.vy = mix(M.vy, dy / dt, 0.4)
  } else if (!pinched) {
    const c = Math.cos(M.tilt),
      ax = x - M.x,
      ay = (y - M.y) / c,
      bx = f.x - M.x,
      by = (f.y - M.y) / c,
      d = (ax * by - ay * bx) / Math.max(ax * ax + ay * ay, (memScale() * 0.4) ** 2)
    M.spin += d
    M.vs = mix(M.vs, d / dt, 0.4)
  }
})
for (const k of ['pointerup', 'pointercancel'])
  addEventListener(k, e => {
    if (!F.delete(e.pointerId)) return
    if (F.size) {
      M.vs = M.vx = M.vy = 0
      return
    }
    stage.classList.remove('drag')
    if (pinched || calm.matches || e.timeStamp - lastMove > 70) M.vs = M.vt = M.vx = M.vy = 0
    if (BALL) {
      M.vs = clamp(M.vs, -7, 7)
      M.vt = clamp(M.vt, -5, 5)
      if (moved < 6) return k === 'pointerup' && tapBall(e.clientX, e.clientY)
      noClick = performance.now() + 350
      if (pinched) {
        if (M.zoom < 1.25) flyTo(null)
        else if (S.focus !== null) {
          const p = memPt(...M.tP.map((v, i) => hub(M.sel < 0 ? MEM[S.focus].b0 : M.sel)[i]))
          if (!p[2] || p[0] < L.x || p[0] > L.x + L.w || p[1] < L.y || p[1] > L.y + L.h) {
            S.focus = null
            M.sel = -1
            marks()
          }
        }
        peek()
      }
      return
    }
    M.vs = clamp(M.vs, -2.2, 2.2)
    M.vx = clamp(M.vx, -1200, 1200)
    M.vy = clamp(M.vy, -1200, 1200)
    if (moved >= 6) {
      noClick = performance.now() + 350
      if (M.free && M.zoom < 1.1) focusMem(null)
      return
    }
    if (k === 'pointerup' && e.target === stage) {
      const nm = nameAt(e.clientX, e.clientY)
      if (nm) return focusMem(S.focus === nm.i ? null : nm.i)
      const q = near(e.clientX, e.clientY, e.pointerType === 'mouse' ? 12 : 20)
      if (q >= 0) openNote(NL[q].id)
      else if (S.focus !== null) focusMem(null)
    }
  })
labels.addEventListener(
  'click',
  e => {
    if (performance.now() < noClick) {
      e.stopPropagation()
      e.preventDefault()
    }
  },
  true,
)
for (const k of ['gesturestart', 'gesturechange']) document.addEventListener(k, e => e.preventDefault(), { passive: false }) // Safari would zoom the whole page
document.addEventListener('focusout', () => {
  if (small.matches) setTimeout(() => scrollTo(0, 0), 60)
}) // and leave it pushed up after typing
stage.addEventListener('pointerleave', () => {
  M.hov = -1
  if (S.view === 'memory' && M.hn >= 0) {
    M.hn = -1
    marks()
    tip()
  }
})
stage.addEventListener(
  'wheel',
  e => {
    if (S.view === 'memory') {
      e.preventDefault()
      if (BALL) {
        M.idle = false
        zoomAt(spot(e.clientX, e.clientY), e.clientX, e.clientY, Math.exp(-e.deltaY * 0.004))
        if (M.zoom < 1.05 && S.focus !== null) flyTo(null)
        return peek()
      }
      M.tz = clamp(M.tz * Math.exp(-e.deltaY * 0.0016), 0.7, 3.2)
    }
  },
  { passive: false },
)

// ---------- side panel ----------
const quota = () =>
  ($('#quota').innerHTML = DATA.capacity
    .map(c => `<div class="q"><span>${esc(c.name)}</span><b>${c.left}%</b><i style="--w:${c.left}%"></i></div>`)
    .join(''))
if (DATA.capacity.length) quota()
else $('.quota').hidden = true
function list() {
  const box = $('#list'),
    q = S.q.trim().toLowerCase(),
    mem = S.view === 'memory'
  $('.find').hidden = mem && !NL.length
  const fi = $('#find')
  fi.placeholder = mem ? 'Search your notes' : 'Find an agent'
  fi.setAttribute('aria-label', fi.placeholder)
  if (fi.value !== (mem ? S.mq : S.q)) fi.value = mem ? S.mq : S.q
  $('#listtitle').textContent = mem ? 'Memory' : 'Agents'
  $('#listcount').textContent = mem ? NOTES.toLocaleString('en-US') : team
  N.forEach(n => (n.li = null))
  if (mem) return memList(box)
  box.innerHTML = ''
  let hits = 0
  for (const l of ['Top', ...LANES]) {
    const g = N.filter(
      n =>
        n.lane === l &&
        n.kind !== 'desk' &&
        n.kind !== 'you' &&
        (!q || (n.name + ' ' + n.job + ' ' + n.group + ' ' + NAME[l] + ' ' + n.tools.join(' ') + ' ' + shape(n)).toLowerCase().includes(q)),
    )
    if (!g.length) continue
    hits += g.length
    if (l !== 'Top')
      mk(`<button class="lh" style="--c:${CSS[l]}"><i></i>${esc(NAME[l])}<span>${g.length}</span></button>`, box).onclick = () =>
        go({ view: 'agents', lane: l, page: 0 })
    for (const n of g) {
      const e = (n.li = mk(
        `<button class="li" data-id="${n.id}" style="--c:${CSS[l]}"><i class="av" data-orb="${n.id}"></i><div><b>${esc(n.name)}${n.job ? ` <span>${esc(n.job)}</span>` : ''}</b><small></small></div></button>`,
        box,
      ))
      e.onclick = () => pick(n)
      e.onpointerenter = () => (S.hov = n)
      e.onpointerleave = () => (S.hov = null)
      e.toggleAttribute('aria-current', S.sel === n)
    }
  }
  if (!hits) mk(`<p class="none">No agent matches "${esc(S.q)}".</p>`, box)
  orbDirty = true
  say()
}
$('#find').oninput = e => {
  if (S.view === 'memory') {
    S.mq = e.target.value
    clearTimeout(ft)
    ft = setTimeout(search, 160)
  } else {
    S.q = e.target.value
    list()
  }
}
let ft,
  FOUND = null
async function search() {
  const q = S.mq.trim()
  if (q.length < 2) {
    FOUND = null
    S.hits = null
    marks()
    return list()
  }
  try {
    const f = await api('find?q=' + encodeURIComponent(q))
    if (S.mq.trim() !== q) return
    FOUND = f
    S.hits = new Set(f.hits.map(h => NB.get(h[0])?.i).filter(i => i !== undefined))
    marks()
    list()
  } catch (x) {
    toast(x.message, true)
  }
}
const noteRow = (n, sub) =>
  `<button class="li nt" data-n="${n.id}" style="--c:${CSS[MEM[n.a].lane]}"><i class="dm"></i><div><b>${esc(n.title)}</b><small>${esc(sub ?? When(n.t))}</small></div></button>`
function memList(box) {
  const q = S.mq.trim(),
    row = m =>
      `<button class="li" data-m="${m.i}" style="--c:${CSS[m.lane]}"><i class="dm"></i><div><b>${esc(m.name)}</b><small>Touched ${when(m.t)}</small></div><em>${m.n.toLocaleString('en-US')}</em></button>`
  let h
  if (q.length > 1 && FOUND)
    h =
      `<p class="lh">${FOUND.total ? plural(FOUND.total, 'note') + ' found' : 'No note mentions that'}</p>` +
      FOUND.hits
        .slice(0, 60)
        .map(x => (NB.get(x[0]) ? noteRow(NB.get(x[0]), x[1] || undefined) : ''))
        .join('')
  else if (NL.length && S.focus !== null) {
    const m = MEM[S.focus]
    h =
      `<button class="li bk" data-back><svg viewBox="0 0 24 24"><path d="m14.5 5.5-6.5 6.5 6.5 6.5"/></svg><div><b>All memory</b></div></button><p class="lh">${esc(m.name)}, newest first</p>` +
      NL.slice(m.b0, m.b0 + Math.min(m.n, 120))
        .map(n => noteRow(n))
        .join('')
  } else
    h = [...new Set(MEM.map(m => m.source))]
      .map(
        k =>
          (k ? `<p class="lh">${esc(k)}</p>` : '') +
          MEM.filter(m => m.source === k)
            .map(row)
            .join(''),
      )
      .join('')
  const y = box.scrollTop
  box.innerHTML = h
  box.scrollTop = box._k === (q || S.focus) ? y : 0
  box._k = q || S.focus
  box.querySelectorAll('[data-m]').forEach(b => {
    b.onclick = () => focusMem(+b.dataset.m)
    b.onpointerenter = () => (M.hov = +b.dataset.m)
    b.onpointerleave = () => (M.hov = -1)
  })
  box.querySelectorAll('[data-n]').forEach(b => {
    const n = NB.get(b.dataset.n)
    b.onclick = () => openNote(n.id)
    b.onpointerenter = () => {
      M.hn = n.i
      marks()
    }
    b.onpointerleave = () => {
      M.hn = -1
      marks()
    }
    b.toggleAttribute('aria-current', S.note?.id === n.id)
  })
  const bk = box.querySelector('[data-back]')
  if (bk) bk.onclick = () => focusMem(null)
  orbDirty = true
}
// ---------- reading a note ----------
async function openNote(id) {
  let n
  try {
    n = await api('note?id=' + id)
  } catch (x) {
    return toast(x.message, true)
  }
  S.sel = null
  S.note = n
  M.hn = -1
  tip()
  const me = NB.get(id),
    d = $('#drawer'),
    ln = me ? MEM[me.a].lane : 'Top'
  d.style.setProperty('--c', CSS[ln])
  d.hidden = false
  const lk = (t, l) =>
    l.length
      ? `<div><h3 class="s">${t}</h3><div class="lks">${l
          .slice(0, 14)
          .map(x => NB.get(x))
          .filter(Boolean)
          .map(x => `<button data-go="${x.id}">${esc(x.title)}</button>`)
          .join('')}${l.length > 14 ? `<span class="muted">and ${l.length - 14} more</span>` : ''}</div></div>`
      : ''
  d.innerHTML = `<button class="x" aria-label="Close"><svg viewBox="0 0 24 24"><path d="m7 7 10 10M17 7 7 17"/></svg></button><div class="nh"><h2>${esc(n.title)}</h2><div class="sub"><i></i>${esc(n.area + (n.folder ? ', ' + n.folder.split('/').slice(-2).join(' / ') : ''))}</div><div class="now">Last touched ${when(n.t)}</div></div>
  <div class="body scroll note"><div class="tx2">${md(n.text, n.to) || '<p class="muted">This note is empty.</p>'}</div>${n.more ? '<p class="muted">Cut here. Open the file to read the rest.</p>' : ''}${lk('Links to', n.links)}${lk('Linked from', n.from)}</div>
  <form class="say">${box('Ask about this note')}</form>`
  d.querySelector('.x').onclick = close
  d.querySelectorAll('[data-go]').forEach(b => (b.onclick = () => openNote(b.dataset.go)))
  writer(d.querySelector('.say'), t => message(CHIEF, t, `\n\nAbout the note "${n.title}"${n.file ? ` (${n.file})` : ''}`))
  if (S.view !== 'memory') go({ view: 'memory' })
  if (BALL && me && M.sel !== me.i) {
    M.idle = false
    flyTo(me.a, me.i)
  }
  marks()
  $$('#list [data-n]').forEach(b => b.toggleAttribute('aria-current', b.dataset.n === id))
  side()
  orbDirty = panesDirty = true
}
$('#fold').onclick = () => {
  S.thin = !S.thin
  side()
}
function side() {
  const none = S.view === 'today' || S.view === 'goals' || S.view === 'machines'
  $('#side').classList.toggle('thin', S.thin || none || ((!!S.sel || !!S.note) && innerWidth < (S.lane || S.view !== 'agents' ? 1400 : 1700)))
  document.body.classList.toggle('sheet', (!!S.sel || !!S.note) && small.matches)
  $('#fold').hidden = none
  orbDirty = true
}

// ---------- prompts you can take with you ----------
// The HQ only looks. It never starts, stops or messages an agent. Buttons that ask for something write the request
// for you and copy it, so you paste it into the agent you want.
async function copy(text, say = 'Copied. Paste it into your agent.') {
  let ok = false
  try {
    await navigator.clipboard.writeText(text)
    ok = true
  } catch {
    const t = mk('<textarea style="position:fixed;opacity:0"></textarea>', document.body)
    t.value = text
    t.select()
    try {
      ok = document.execCommand('copy')
    } catch {}
    t.remove()
  }
  toast(ok ? say : 'This browser blocked copying.', !ok)
  return ok
}
const about = n => `${n.name}${n.job ? ` (${n.job})` : ''}${n.lane === 'Top' ? '' : ', ' + NAME[n.lane]}`
const where = n => (n.file ? `\nIts role file: ${n.file}` : '')
const askTo = {
  run: n => `Run ${about(n)} once now, exactly as its role file says. Same limits as always. Finish with a short plain update.${where(n)}`,
  pause: n =>
    `Pause ${about(n)}. Turn its schedule off without deleting it, check that it saved, set its "status" to "paused" in my-hq/hq.json, then tell me in one line.${where(n)}`,
  on: n =>
    `Turn ${about(n)} back on. Switch its schedule on again, check that it saved, remove "status" from it in my-hq/hq.json, then tell me in one line.${where(n)}`,
}
const message = (n, text, extra = '') =>
  copy(
    `Message for ${about(n)}:\n\n${text}${extra}${where(n) && '\n' + where(n)}`,
    `Copied. Paste it into ${n.kind === 'chief' ? 'your ' + n.name + ' chat' : n.name + "'s chat"}.`,
  )

// ---------- drawer ----------
const SEND =
    '<svg viewBox="0 0 24 24"><rect x="8.500" y="8.500" width="11" height="11" rx="2.500"/><path d="M15.500 5.500h-8a2 2 0 0 0-2 2v8"/></svg>',
  CROSS = '<svg viewBox="0 0 24 24"><path d="m7 7 10 10M17 7 7 17"/></svg>'
const box = (hint, id = 'msg') =>
  `<textarea id="${id}" rows="1" maxlength="8000" placeholder="${esc(hint)}" aria-label="${esc(hint)}"></textarea><button aria-label="Copy the message" title="Copy the message">${SEND}</button>`
// A text box that grows as you type and copies on Enter.
function writer(form, f, max = 130) {
  const m = form.querySelector('textarea'),
    grow = (m.oninput = () => {
      m.style.height = 'auto'
      m.style.height = Math.min(max, m.scrollHeight) + 'px'
      m.style.overflowY = m.scrollHeight > max ? 'auto' : 'hidden'
    })
  m.onkeydown = e => {
    e.stopPropagation()
    if (e.key === 'Escape') m.blur()
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
      e.preventDefault()
      form.requestSubmit()
    }
  }
  form.onsubmit = async e => {
    e.preventDefault()
    const t = m.value.trim()
    if (!t) {
      m.focus()
      return toast('Write a message first.')
    }
    if ((await f(t)) !== false) {
      m.value = ''
      grow()
    }
  }
}
function pick(n, tab) {
  if (!n) return close()
  const same = S.sel === n
  S.sel = n
  if (S.note) {
    S.note = null
    marks()
  }
  S.hov = null
  S.tab = tab || (n.report ? 'report' : 'info')
  if (S.view === 'agents' && n.lane !== 'Top' && (n.lane !== S.lane || (!n.head && n.pod !== S.page))) go({ lane: n.lane, page: n.head ? 0 : n.pod })
  const d = $('#drawer'),
    real = n.kind !== 'desk' && n.kind !== 'you'
  d.style.setProperty('--c', CSS[n.lane])
  d.hidden = false
  d.innerHTML = `<button class="x" aria-label="Close">${CROSS}</button>
  <div class="dh"><i class="av hero" data-orb="${n.id}" data-big></i><div><h2>${esc(n.name)}</h2><div class="sub"><i></i>${esc(n.lane === 'Top' ? (n.kind === 'you' ? 'Everyone reports to you' : `Leads ${plural(LANES.length, 'unit')}`) : NAME[n.lane] + (n.job || n.group ? ', ' + (n.job || n.group) : ''))}</div><div class="now"></div></div></div>
  ${real ? '<div class="acts"></div>' : ''}
  ${n.report ? `<div class="tb" role="tablist"><button role="tab" data-t="report">Last report</button><button role="tab" data-t="info">Details</button></div>` : ''}
  <div class="body scroll" id="dbody"></div>
  ${real ? `<form class="say">${box('Write to ' + n.name)}</form>` : ''}`
  d.querySelector('.x').onclick = close
  d.querySelectorAll('[data-t]').forEach(
    b =>
      (b.onclick = () => {
        S.tab = b.dataset.t
        body()
      }),
  )
  if (real) {
    writer(d.querySelector('.say'), t => message(n, t))
    acts(n)
  }
  $$('#list .li').forEach(e => e.toggleAttribute('aria-current', e.dataset.id === n.id))
  n.li?.scrollIntoView({ block: 'nearest' })
  side()
  orbDirty = panesDirty = true
  body()
  if (!same) $('#dbody').scrollTop = 0
}
function close() {
  if (!S.sel && !S.note) return
  S.sel = null
  if (S.note) {
    S.note = null
    marks()
    $$('#list [data-n]').forEach(e => e.removeAttribute('aria-current'))
  }
  $('#drawer').hidden = true
  side()
  $$('#list .li').forEach(e => e.removeAttribute('aria-current'))
  orbDirty = panesDirty = true
}
function acts(n) {
  const e = $('#drawer .acts'),
    off = n.state === 'off'
  e.innerHTML =
    (off
      ? '<button class="gh" data-k="on">Copy "turn on" prompt</button>'
      : '<button class="gh" data-k="run">Copy "run now" prompt</button><button class="gh" data-k="pause">Copy "pause" prompt</button>') +
    (n.link ? `<a class="gh" href="${esc(n.link)}" target="_blank" rel="noopener noreferrer">Open</a>` : '')
  e.querySelectorAll('[data-k]').forEach(b => (b.onclick = () => copy(askTo[b.dataset.k](n))))
}
const md = (t, wl) => {
  t = t.replace(/^---\n[\s\S]*?\n---\n/, '')
  const inl = x =>
    esc(x)
      .replace(/!\[\[([^\]]*)\]\]/g, '<i>Picture: $1</i>')
      .replace(/!\[([^\]]*)\]\([^)]*\)/g, '<i>Picture: $1</i>')
      .replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_, a, b) => {
        const k = wl?.[a.split('#')[0].split('/').pop().trim().replace(/\.md$/, '').toLowerCase()]
        return k ? `<button class="wl" data-go="${k}">${b || a}</button>` : b || a
      })
      .replace(/`([^`]+)`/g, '<code>$1</code>')
      .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>')
      .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
      .replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>')
  let o = '',
    l = null,
    code = null
  const end = () => {
    if (l) {
      o += `</${l}>`
      l = null
    }
  }
  for (const raw of t.split('\n')) {
    const x = raw.trim().replace(/^>+\s?/, '')
    let m
    if (/^```/.test(x)) {
      if (code === null) {
        end()
        code = []
      } else {
        o += `<pre>${esc(code.join('\n'))}</pre>`
        code = null
      }
      continue
    }
    if (code) {
      code.push(raw)
      continue
    }
    if (!x) {
      end()
      continue
    }
    if ((m = x.match(/^[-*•]\s+(.*)/)) || (m = x.match(/^\d+[.)]\s+(.*)/))) {
      const k = /^\d/.test(x) ? 'ol' : 'ul'
      if (l !== k) {
        end()
        o += `<${k}${k === 'ol' ? ` start="${parseInt(x)}"` : ''}>`
        l = k
      }
      o += `<li>${inl(m[1])
        .replace(/^\[ \]\s*/, '☐ ')
        .replace(/^\[[xX]\]\s*/, '☑ ')}</li>`
      continue
    }
    end()
    if (/^\|[-\s|:]+\|$/.test(x) || /^-{3,}$/.test(x)) continue
    if (x[0] === '|') {
      o += `<p class="tr">${x
        .slice(1, -1)
        .split('|')
        .map(c => `<span>${inl(c.trim())}</span>`)
        .join('')}</p>`
      continue
    }
    o += (m = x.match(/^#+\s+(.*)/)) ? `<h4>${inl(m[1])}</h4>` : `<p>${inl(x)}</p>`
  }
  end()
  return o
}
function body() {
  const n = S.sel,
    e = $('#dbody')
  if (!e) return
  if (S.tab === 'report' && !n.report) S.tab = 'info'
  $$('#drawer [data-t]').forEach(b => b.setAttribute('aria-selected', b.dataset.t === S.tab))
  const nw = $('#drawer .now')
  if (nw && nw.textContent !== status(n)) nw.textContent = status(n)
  const h =
    S.tab === 'report'
      ? `<div class="mm me">${n.report.at ? `<small>${When(n.report.at)}</small>` : ''}<div class="tx2">${md(n.report.text)}</div></div>`
      : info(n)
  if (e._h === h) return
  e._h = h
  e.innerHTML = h
  const g = e.querySelector('button[data-gof]')
  if (g) g.onclick = () => go({ view: 'goals', goal: g.dataset.gof })
}
// What this agent is working toward.
function goalOf(n) {
  if (!BOOK || !DATA.tabs.includes('goals')) return ''
  const g = BOOK.goals
    .filter(g => g.status === 'on' && g.period >= BOOK.now[g.level] && (g.owner === n.id || g.team.includes(n.id)))
    .sort((a, b) => LEVELS.indexOf(a.level) - LEVELS.indexOf(b.level))[0]
  if (!g) return ''
  const up = g.feeds && BOOK.goals.find(q => q.id === g.feeds)
  return `<button class="gof" data-gof="${g.level}"><small>${esc(g.pod || (g.owner === n.id ? 'Its goal' : 'Helps with'))}</small><b>${esc(g.title)}</b>${up ? `<span>Feeds: ${esc(up.title)}</span>` : ''}</button>`
}
function info(n) {
  if (n.kind === 'you') return '<p>This is you. Add an agent with "role": "chief" and it takes this spot.</p>'
  if (n.kind === 'desk')
    return `<p>${esc(NAME[n.lane])} has no Commander yet, so its agents report straight up. Give one agent "role": "commander" and it takes this spot.</p>`
  const max = Math.max(...n.week, 1),
    rr = RUNS.get(n.id).slice(-6).reverse(),
    sum = n.week.reduce((a, b) => a + b, 0),
    names = n.week.map((_, i) => new Date(AT - (6 - i) * 864e5).toLocaleDateString('en-US', { weekday: 'short' }))
  const row = (k, v) => (v ? `<dt>${k}</dt><dd>${esc(v)}</dd>` : '')
  return `${goalOf(n)}${n.about ? `<p>${esc(n.about)}</p>` : ''}
  <dl>${row('Runs', n.cadence)}${row('Next', n.next && When(n.next))}${row('Powered by', n.ai && (n.ai === 'No AI' ? 'A plain script, no AI' : n.ai + (n.model ? ' ' + n.model : '')))}${row('Works in', n.tools.join(', '))}${row('Pod', n.group)}${row('Job', shape(n))}${row('Role file', n.file)}</dl>
  ${sum ? `<div><h3 class="s">Runs, last 7 days</h3><div class="wk" style="margin-top:8px">${n.week.map((v, i) => `<div><span>${v}</span><i style="--h:${(v / max) * 60}%"></i>${names[i]}</div>`).join('')}</div></div>` : '<p class="muted">No runs recorded yet.</p>'}
  ${rr.length ? `<div><h3 class="s">Latest</h3><div class="rl">${rr.map(r => `<div><b>${fmt(r[1])}</b><span>${day(r[1]) ? day(r[1])[0].toUpperCase() + day(r[1]).slice(1) : 'Today'}${r[3] ? ', failed' : ''}</span><span>${dur(r[2] - r[1])}</span></div>`).join('')}</div></div>` : ''}`
}
let toastT
function toast(t, bad, f, label = 'View', ms) {
  const e = $('#toast')
  e.innerHTML = `${bad ? '<i class="bd"></i>' : ''}<span>${esc(t)}</span>${f ? `<button>${esc(label)}</button>` : ''}`
  e.classList.add('on')
  if (f)
    e.querySelector('button').onclick = () => {
      e.classList.remove('on')
      f()
    }
  clearTimeout(toastT)
  toastT = setTimeout(() => e.classList.remove('on'), ms || (bad ? 7000 : 4500))
}

// ---------- AI left: clean bars in the rail, the full graph here ----------
const AIC = { Claude: '#dc805a', Codex: '#6181e9', Gemini: '#18a486', Grok: '#e45b67' },
  SPARE = ['#b48cf2', '#d8a72c', '#4fb3d9', '#9aa5b8']
let QD = 1
function quotaGraph(el) {
  const now = AT / 1000,
    span = QD * 86400,
    H = DATA.history || {},
    w = el.clientWidth,
    h = small.matches ? 170 : 196,
    L0 = 34,
    R0 = 74,
    T = 10,
    B = 24,
    iw = w - L0 - R0,
    ih = h - T - B,
    x = t => L0 + iw * (1 - (now - t) / span),
    y = v => T + ih * (1 - v / 100)
  const ser = DATA.capacity.map((c, i) => {
    const all = H[c.name] || [],
      pts = all.filter(p => p[0] >= now - span),
      cur = all.at(-1)
    const sm = cur ? all.filter(p => p[0] >= cur[0] - 86400 && p[2] === cur[2]) : [],
      f = sm[0],
      rate = cur && sm.length > 2 && cur[0] - f[0] >= 14400 ? (Math.max(0, f[1] - cur[1]) * 86400) / (cur[0] - f[0]) : null
    const out =
      cur && now - cur[0] > 14400
        ? 'No recent reading'
        : c.left <= 0
          ? 'Used up'
          : c.left < 10 || (rate !== null && cur[2] && (rate * (cur[2] - cur[0])) / 86400 >= c.left)
            ? 'Will run out early'
            : c.left < 20
              ? 'Running low'
              : 'Plenty left'
    return { ...c, pts, rate, out, c: c.color || AIC[c.name] || SPARE[i % 4] }
  })
  const ends = ser
    .filter(s => s.pts.length)
    .map(s => ({ s, y: y(s.pts.at(-1)[1]) }))
    .sort((a, b) => a.y - b.y)
  ends.forEach((e, i) => (e.ly = i ? Math.max(e.y, ends[i - 1].ly + 15) : e.y))
  const over = ends.length ? ends.at(-1).ly - (h - B) : 0
  if (over > 0) ends.forEach(e => (e.ly -= over))
  const seen = ser.some(s => s.pts.length > 1),
    path = p => {
      let a = '',
        g = ''
      p.forEach((q, i) => {
        const o = p[i - 1],
          k = `${x(q[0]).toFixed(1)} ${y(q[1]).toFixed(1)}`
        if (!o || o[2] !== q[2]) a += 'M' + k
        else if (q[0] - o[0] > 5400) {
          g += `M${x(o[0]).toFixed(1)} ${y(o[1]).toFixed(1)}L${k}`
          a += 'M' + k
        } else a += 'L' + k
      })
      return [a, g]
    }
  const ticks = QD === 1 ? [0, 6, 12, 18] : [0, 48, 96, 144],
    tl = q => {
      const d = new Date((now - q * 3600) * 1000)
      return q === 0 ? 'Now' : QD === 1 ? d.toLocaleTimeString('en-US', { hour: 'numeric' }) : d.toLocaleDateString('en-US', { weekday: 'short' })
    }
  el.innerHTML = `<div class="qh"><h2>AI left this week</h2>${
    !seen
      ? ''
      : `<div class="tb sm">${[
          [1, '24 hours'],
          [7, '7 days'],
        ]
          .map(([d, t]) => `<button data-d="${d}" aria-selected="${QD === d}">${t}</button>`)
          .join('')}</div>`
  }</div>
  <div class="qp"${seen ? '' : ' hidden'}><svg style="width:${w}px;height:${h}px" role="img" aria-label="AI left over time, by plan">${[0, 50, 100].map(v => `<path d="M${L0} ${y(v)}H${L0 + iw}" stroke="rgba(255,255,255,${v ? 0.1 : 0.24})" stroke-width="1"/><text x="${L0 - 7}" y="${y(v) + 4}" text-anchor="end">${v}%</text>`).join('')}${ticks.map(q => `<text x="${x(now - q * 3600)}" y="${h - 5}" text-anchor="${q ? 'middle' : 'end'}">${tl(q)}</text>`).join('')}
  ${ser
    .map(s => {
      const [a, g] = path(s.pts)
      return `<path d="${a}" stroke="${s.c}" stroke-width="2"/>${g ? `<path d="${g}" stroke="${s.c}" stroke-width="1.5" stroke-dasharray="2 5" opacity=".7"/>` : ''}`
    })
    .join('')}
  ${ends.map(e => `<circle cx="${L0 + iw}" cy="${e.y}" r="4" fill="${e.s.c}" stroke="#1b1f29" stroke-width="2"/><path d="M${L0 + iw + 6} ${e.y}L${L0 + iw + 14} ${e.ly}" stroke="${e.s.c}" stroke-width="1"/><text class="nm" x="${L0 + iw + 18}" y="${e.ly + 4}">${esc(e.s.name)}</text>`).join('')}<path class="cr" d="" stroke="rgba(255,255,255,.6)" stroke-width="1"/></svg></div>
  <div class="qc" style="--n:${Math.min(4, ser.length)}">${ser.map(s => `<div><span><i style="background:${s.c}"></i>${esc(s.name)}</span><b>${s.left}%</b><small>${s.out}</small>${s.reset ? `<small>Resets ${new Date(s.reset).toLocaleDateString('en-US', { weekday: 'short' })} ${fmt(s.reset).replace(':00', '')}</small>` : ''}${s.rate !== null ? `<small>Uses ${s.rate < 1 ? 'under 1' : Math.round(s.rate)}% a day</small>` : ''}</div>`).join('')}</div>`
  el.querySelectorAll('[data-d]').forEach(
    b =>
      (b.onclick = () => {
        QD = +b.dataset.d
        quotaGraph(el)
      }),
  )
  const pl = el.querySelector('.qp'),
    cr = el.querySelector('.cr')
  pl.onpointermove = e => {
    const b = pl.getBoundingClientRect(),
      px = clamp(e.clientX - b.left, L0, L0 + iw),
      t = now - span * (1 - (px - L0) / iw)
    cr.setAttribute('d', `M${px} ${T}V${T + ih}`)
    const rows = ser
      .map(s => {
        const p = s.pts.filter(q => q[0] <= t + 450).at(-1)
        return p
          ? `<i style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${s.c};margin-right:6px"></i>${esc(s.name)} <b>${Math.round(p[1])}%</b>`
          : ''
      })
      .filter(Boolean)
    rows.length ? tip(`${When(t * 1000)}<br>` + rows.join('<br>'), e.clientX, b.top + T - 4) : tip()
  }
  pl.onpointerleave = () => {
    cr.setAttribute('d', '')
    tip()
  }
}
let qgx = 0
const qgw = new ResizeObserver(e => {
  const w = Math.round(e[0].contentRect.width)
  if (w && w !== qgx) {
    qgx = w
    quotaGraph($('#qg'))
  }
})
const qpop = $('#qpop'),
  qbtn = $('.quota')
const quotaPop = on => {
  qpop.hidden = !on
  qbtn.setAttribute('aria-expanded', on)
  if (on) quotaGraph(qpop)
}
qbtn.onclick = () => quotaPop(qpop.hidden)
addEventListener('pointerdown', e => {
  if (!qpop.hidden && !qpop.contains(e.target) && !qbtn.contains(e.target)) quotaPop(false)
})

// ---------- staying live ----------
function apply(d) {
  if (d.sig !== DATA.sig) return location.reload()
  const nodes = DATA.nodes
  DATA = { ...d, nodes, memory: DATA.memory }
  AT = d.at
  T0 = AT - 24 * HOUR
  T1 = AT + 10 * HOUR
  SOON = d.soon
  for (const x of d.nodes) {
    const n = BY.get(x.id)
    for (const k of ['running', 'always', 'state', 'last', 'next', 'ai', 'model', 'cadence', 'week', 'about', 'tools', 'file', 'link', 'report'])
      n[k] = x[k]
  }
  RUNS.forEach(v => (v.length = 0))
  for (const q of d.runs) RUNS.get(q[0])?.push(q)
  cache.now = null
  cache.t = -1
  stamp()
  quota()
  if (!scrub) ribbon()
  say()
  if (S.sel) body()
  badge()
  if (small.matches) orbDirty = true
  if (S.view === 'today' && !rolling() && !$('#v-today').contains(document.activeElement)) {
    const v = $('#v-today'),
      y = v.scrollTop,
      by = $('#v-today .tx2')?.scrollTop || 0
    today()
    const b = $('#v-today .tx2')
    if (b) b.scrollTop = by
    v.scrollTop = y
    panesDirty = orbDirty = true
  }
  if (S.view === 'machines' && !rolling()) machines()
  if (!(S.view === 'goals' && rolling()) && (S.view !== 'goals' || (!busy() && !/INPUT|TEXTAREA/.test(document.activeElement?.tagName)))) loadBook()
}
const refresh = async () => {
  if (document.hidden) return
  try {
    apply(await api('state'))
  } catch {
    stamp(true)
  }
}
setInterval(refresh, DEMO ? 20000 : 4000)
addEventListener('visibilitychange', refresh)
const stamp = down =>
  ($('#stamp').innerHTML = DEMO
    ? '<b>Demo</b><i>, made-up companies</i>'
    : `<em class="${down ? 'off' : ''}"></em><b>${down ? 'Server stopped' : 'Live'}</b><i>, ${fmt(AT)}</i>`)
// What needs a person: questions, failed runs, stuck agents, and anything wrong in the data file.
const waiting = () => [
  ...DATA.problems.map(p => ({
    b: 'Check your data file',
    s: p,
    k: 'Copy fix prompt',
    f: () =>
      copy(`My Agent HQ found a problem in my-hq/hq.json: ${p}\nFix it using docs/DATA.md, then run "node hq.mjs check" until it says all good.`),
  })),
  ...DATA.asks.map(a => ({
    b: a.title,
    s: a.text,
    k: 'Answer',
    f: () => {
      pick(BY.get(a.node) || CHIEF)
      $('#msg')?.focus()
    },
    c: a.node && BY.get(a.node).lane,
  })),
  ...DATA.failed
    .filter(f => !f.fixed)
    .map(f => ({ b: f.name + ' failed', s: When(f.t), k: 'Look', f: () => pick(BY.get(f.node), 'info'), c: BY.get(f.node).lane })),
  ...bad()
    .filter(n => !DATA.failed.some(f => f.node === n.id))
    .map(n => ({
      b: n.name + ' is ' + status(n).toLowerCase(),
      s: n.last ? 'Last run ' + when(n.last) : '',
      k: 'Look',
      f: () => pick(n, 'info'),
      c: n.lane,
    })),
]
const badge = () => {
  const k = waiting().length,
    b = $('.tabs [data-view=today] kbd')
  b.textContent = k || DATA.tabs.indexOf('today') + 1
  b.classList.toggle('nb', !!k)
}

// ---------- the day ribbon ----------
let scrub = false
const track = $('#track'),
  X = t => (t - T0) / (T1 - T0)
function ribbon() {
  const w = track.clientWidth,
    h = track.clientHeight
  if (!w) return
  const sm = small.matches,
    pad = sm ? 0 : 66,
    top = sm ? 27 : 31,
    rh = (h - top - 9) / (LANES.length + 1),
    iw = w - pad
  track._pad = pad
  track._iw = iw
  const px = t => pad + X(t) * iw
  let s = ''
  const st = new Date(T0)
  st.setMinutes(0, 0, 0)
  const every = iw > 900 ? 2 : iw > 520 ? 4 : 8
  for (let t = +st + HOUR; t < T1; t += HOUR) {
    const d = new Date(t),
      hr = d.getHours()
    if (hr % every || Math.abs(px(t) - px(AT)) < 40) continue
    s += `<path d="M${px(t)} ${top - 3}V${h - 8}" stroke="rgba(255,255,255,${hr ? 0.07 : 0.26})"/><text x="${px(t)}" y="19" text-anchor="middle">${hr === 0 ? 'Midnight' : hr === 12 ? 'Noon' : (hr % 12) + (hr < 12 ? ' am' : ' pm')}</text>`
  }
  const rows = ['Top', ...LANES]
  if (!sm)
    rows.forEach(
      (l, i) =>
        (s += `<text class="rw" x="0" y="${top + rh * (i + 0.5) + 4}" style="font-size:${Math.min(11, rh + 1)}px">${esc(l === 'Top' ? (CHIEF.kind === 'you' ? 'You' : 'Chief') : NAME[l].length > 10 ? NAME[l].slice(0, 9) + '…' : NAME[l])}</text>`),
    )
  for (const [id, a, b] of DATA.runs) {
    if (b < T0) continue
    const l = BY.get(id).lane,
      y = top + rows.indexOf(l) * rh + 1.5,
      x = px(Math.max(a, T0))
    s += `<rect x="${x}" y="${y}" width="${Math.max(2.5, px(b) - x)}" height="${rh - 3}" rx="1.3" fill="${CSS[l]}" stroke="none"/>`
  }
  for (const q of SOON)
    if (q.t < T1) {
      const l = BY.get(q.node).lane,
        y = top + rows.indexOf(l) * rh + 2
      s += `<rect x="${px(q.t) - 1.5}" y="${y}" width="4" height="${rh - 4}" rx="1.6" fill="none" stroke="${CSS[l]}" stroke-width="1.2"/>`
    }
  s += `<path d="M${px(AT)} ${top - 4}V${h - 7}" stroke="rgba(255,255,255,.5)" stroke-dasharray="2 3"/>`
  track.innerHTML = `<svg aria-hidden="true">${s}</svg><div id="head"><span></span></div>`
  headAt()
}
function headAt() {
  const h = $('#head')
  if (!h) return
  const t = S.t ?? AT,
    x = track._pad + X(t) * track._iw,
    s = h.firstElementChild,
    tx = S.t === null ? 'Now' : fmt(t)
  if (s.textContent !== tx) s.textContent = tx
  h.style.transform = `translateX(${x}px)`
  const m = track._iw + track._pad - x
  h.style.setProperty('--sh', m < 34 ? `calc(-100% + ${m}px)` : '-50%')
  track.setAttribute('aria-valuenow', Math.round(X(t) * 100))
  track.setAttribute('aria-valuetext', S.t === null ? 'Now' : When(t))
}
function setT(t) {
  S.t = t === null ? null : clamp(t, T0, T1)
  headAt()
  say()
  if (S.sel) {
    const e = $('#drawer .now')
    if (e) e.textContent = status(S.sel)
  }
}
const evT = e => {
  const r = track.getBoundingClientRect()
  return T0 + clamp((e.clientX - r.left - track._pad) / track._iw, 0, 1) * (T1 - T0)
}
track.onpointerdown = e => {
  scrub = true
  play(false)
  track.setPointerCapture(e.pointerId)
  const t = evT(e)
  setT(Math.abs(t - AT) < 10 * 6e4 ? null : t)
  tip()
}
track.onpointermove = e => {
  const t = evT(e)
  if (scrub) return setT(Math.abs(t - AT) < 10 * 6e4 ? null : t)
  const r = track.getBoundingClientRect(),
    sm = small.matches,
    top = sm ? 27 : 31,
    i = Math.floor((e.clientY - r.top - top) / ((r.height - top - 9) / (LANES.length + 1))),
    l = ['Top', ...LANES][i],
    win = (6 / track._iw) * (T1 - T0)
  if (!l) return tip()
  const a = DATA.runs
      .filter(q => BY.get(q[0]).lane === l && t > q[1] - win && t < q[2] + win)
      .sort((p, q) => Math.abs(p[1] - t) - Math.abs(q[1] - t))[0],
    b = !a && SOON.find(q => BY.get(q.node).lane === l && Math.abs(q.t - t) < win)
  a
    ? tip(`<b>${esc(BY.get(a[0]).name)}</b><br>${When(a[1])}, ran ${dur(a[2] - a[1])}`, e.clientX, r.top - 6)
    : b
      ? tip(`<b>${esc(b.name)}</b><br>Due ${when(b.t)}`, e.clientX, r.top - 6)
      : tip()
}
track.onpointerup = track.onpointercancel = () => (scrub = false)
track.onpointerleave = () => tip()
track.onkeydown = e => {
  const k = { ArrowLeft: -1, ArrowRight: 1 }[e.key]
  if (k) {
    e.preventDefault()
    e.stopPropagation()
    play(false)
    const t = (S.t ?? AT) + k * 15 * 6e4
    setT(Math.abs(t - AT) < 7 * 6e4 ? null : t)
  }
  if (e.key === 'Home') setT(T0)
  if (e.key === 'End') setT(null)
}
function play(on = !S.playing) {
  S.playing = on
  document.body.classList.toggle('playing', on)
  $('#play').setAttribute('aria-label', on ? 'Stop the replay' : 'Replay the last 24 hours')
  if (on && (S.t === null || S.t >= AT)) setT(T0)
}
$('#play').onclick = () => play()

// ---------- tooltip ----------
function tip(a, x, y) {
  const e = $('#tip')
  if (!a) {
    e.style.opacity = 0
    e._n = null
    return
  }
  if (typeof a === 'object') {
    e._n = a
    e.innerHTML = `<b>${esc(a.name)}</b>${a.job ? ', ' + esc(/^[A-Z]{2}|^I\b/.test(a.job) ? a.job : a.job[0].toLowerCase() + a.job.slice(1)) : ''}<br>${esc(status(a))}`
    x = a.b.sx
    y = a.b.sy - a.b.sr - 8
  } else e.innerHTML = a
  e.style.opacity = 1
  const w = e.offsetWidth,
    h = e.offsetHeight
  e.style.transform = `translate(${clamp(x - w / 2, 8, W - w - 8)}px,${Math.max(8, y - h)}px)`
}

// ---------- pages ----------
const empty = (title, text, label, prompt) =>
  `<section class="card glass empty"><h2>${esc(title)}</h2><p class="muted">${esc(text)}</p><div class="acts"><button class="gh" data-copy="${esc(prompt)}">${esc(label)}</button></div></section>`
const wireCopy = el => el.querySelectorAll('[data-copy]').forEach(b => (b.onclick = () => copy(b.dataset.copy)))
const PROMPTS = {
  runs: 'Turn on run tracking for my Agent HQ. Read docs/DATA.md, the part called "Runs". Show me exactly what you would change in each schedule or setting and wait for my yes before changing anything.',
  goals:
    'Help me write the first goals for my Agent HQ. Ask me for one goal per unit for this week: the number, the route to get there, a limit it can\'t cross, and when to try a new route. Then add them to my-hq/hq.json using docs/DATA.md and run "node hq.mjs check".',
  memory:
    'Connect my notes to my Agent HQ. Ask me which folders of markdown notes to show. Add each one to "memory" in my-hq/hq.json with a "folder", using docs/DATA.md. Then run "node hq.mjs check".',
  machines:
    'Add my computers and phones to "machines" in my-hq/hq.json, using docs/DATA.md. Ask me which ones run agents. Then run "node hq.mjs check".',
  ai: 'Add how much of each AI plan I have left this week to "ai" in my-hq/hq.json, using docs/DATA.md. Ask me where I check it today. Don\'t open any key, token or login file.',
}
function today() {
  const el = $('#v-today'),
    h = new Date().getHours(),
    hi = (h < 5 ? 'Still up' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening') + (DATA.you ? ', ' + DATA.you : '')
  const a = new Date(AT)
  a.setHours(8, 0, 0, 0)
  if (+a > AT) a.setDate(a.getDate() - 1)
  const n1 = +a,
    n0 = n1 - 10 * HOUR,
    night = DATA.runs.filter(r => r[1] >= n0 && r[1] < n1),
    who = new Map()
  night.forEach(r => who.set(r[0], (who.get(r[0]) || 0) + r[2] - r[1]))
  const mins = Math.round([...who.values()].reduce((p, q) => p + q, 0) / 6e4),
    top = [...who].sort((p, q) => q[1] - p[1]).slice(0, 5)
  const max = Math.max(1, ...DATA.days.map(d => d.ok + d.failed)),
    tot = DATA.days.reduce((s, d) => s + d.ok + d.failed, 0),
    fl = DATA.days.reduce((s, d) => s + d.failed, 0),
    last = DATA.days.at(-1),
    day24 = DATA.runs.filter(r => r[1] > T0),
    by = ['Top', ...LANES].map(l => [l, day24.filter(r => BY.get(r[0]).lane === l).length])
  const wt = waiting(),
    verdict = wt.length ? `${plural(wt.length, 'thing')} ${wt.length > 1 ? 'need' : 'needs'} you.` : 'No agent is stuck.',
    fx1 = DATA.failed.filter(f => f.fixed).length,
    sum = last.ok + last.failed,
    brief = CHIEF.report
  const sub = DATA.anyRuns
    ? `${verdict} ${who.size ? plural(who.size, 'agent') + ' worked overnight' : 'Nobody worked overnight'}, and ${last.failed ? `${last.failed} of ${sum} runs today failed${fx1 >= last.failed ? ', then recovered' : ''}` : sum ? `all ${sum} runs today went through` : 'nothing has run yet today'}. ${asleep() ? `${plural(asleep(), 'agent')} ${asleep() > 1 ? 'are' : 'is'} paused.` : ''}`
    : `${verdict} ${plural(AGENTS.length, 'agent')} on the chart. Turn on run tracking to see when they work.`
  const html = `<div class="bento">
  <section class="card glass hello"><i class="av" data-orb="${CHIEF.id}" data-big></i><div class="tx"><h1>${esc(hi)}</h1><p>${sub}</p></div>${night.length && DATA.tabs.includes('agents') ? '<button class="gh big2" id="rep"><svg viewBox="0 0 24 24"><path d="M8 5.5v13l11-6.5z" fill="currentColor" stroke="none"/></svg>Replay last night</button>' : ''}${CHIEF.kind === 'chief' ? `<form class="say wide" id="hey">${box(small.matches ? 'Write to ' + CHIEF.name : `Write to ${CHIEF.name}, then paste it into that chat`, 'heym')}</form>` : ''}</section>
  <section class="card glass c7 brief"><h2>${brief ? 'Latest brief' : 'Brief'} <small>${brief?.at ? When(brief.at) : ''}</small></h2>${brief ? `<div class="tx2 scroll" tabindex="0">${md(brief.text)}</div><div class="acts">${small.matches ? '<button class="gh" id="rall">Read all</button>' : ''}<button class="gh" id="rply">Reply</button></div>` : `<p class="muted" style="margin-top:12px">${CHIEF.kind === 'chief' ? `No brief yet. When ${esc(CHIEF.name)} writes a "report", it shows up here.` : 'Add a Chief of Staff and its daily brief shows up here.'}</p>`}</section>
  <section class="card glass c5"><h2>Needs you</h2>${
    wt.length
      ? `<div class="rows" style="margin-top:8px">${wt
          .slice(0, 6)
          .map(
            (q, i) =>
              `<div><i class="dot" style="--c:${CSS[q.c] || CSS.Top}"></i><span class="two"><b>${esc(q.b)}</b><small title="${esc(q.s)}">${esc(q.s)}</small></span><button class="gh sm r" data-w="${i}">${q.k}</button></div>`,
          )
          .join('')}</div>`
      : '<p class="muted" style="margin:10px 0 4px">No agent is stuck or waiting for an answer.</p>'
  }${DATA.found?.length ? `<div class="rows"><div><i class="dot" style="--c:var(--ink3)"></i><span class="two"><b>${plural(DATA.found.length, 'agent')} not on the chart yet</b><small title="${esc(DATA.found.map(f => f.name).join(', '))}">${esc(DATA.found.map(f => f.name).join(', '))}</small></span><button class="gh sm r" data-copy="${esc(`These agents aren't on my Agent HQ chart yet: ${DATA.found.map(f => f.from).join(', ')}. For each one, suggest where it goes, or add it to "ignore". Wait for my yes, then update my-hq/hq.json and run "node hq.mjs check".`)}">Copy prompt</button></div></div>` : ''}<h2 style="margin-top:22px">Coming up</h2>${
    SOON.length
      ? `<div class="rows" style="margin-top:8px">${SOON.slice(0, 5)
          .map(
            s =>
              `<div><i class="dot" style="--c:${CSS[s.lane]}"></i><button class="two" data-a="${s.node}"><b>${esc(s.name)}</b><small>${When(s.t)}</small></button></div>`,
          )
          .join('')}</div>`
      : '<p class="muted" style="margin-top:10px">Nothing has a schedule yet.</p>'
  }</section>
  ${
    DATA.anyRuns
      ? `<section class="card glass c5"><h2>Night shift <small>${fmt(n0)} to ${fmt(n1)}</small></h2><div class="big">${(mins / 60).toFixed(1)} hrs</div><p class="muted">of agent work across ${plural(night.length, 'run')}</p><div class="rows" style="margin-top:12px">${top
          .map(([id, ms]) => {
            const n = BY.get(id)
            return `<button class="rw2" data-a="${id}"><i class="av" data-orb="${id}"></i><b>${esc(n.name)}</b><span class="r">${dur(ms)}</span></button>`
          })
          .join('')}</div></section>
  <section class="card glass c7"><h2>Runs, last 7 days <small>${plural(tot, 'run')}, ${fl} failed</small></h2><div class="bars">${DATA.days
    .map(d => {
      const v = d.ok + d.failed
      return `<button class="${v === max || d === last ? 'pk' : ''}" data-d="${d.date}" aria-label="${d.date}: ${v} runs, ${d.failed} failed"><b>${v}</b><i style="--h:${(v / max) * 140}"></i></button>`
    })
    .join(
      '',
    )}</div><div class="days">${DATA.days.map(d => `<span>${d === last ? 'Today' : new Date(d.date + 'T12:00').toLocaleDateString('en-US', { weekday: 'short' })}</span>`).join('')}</div>
   <h2 style="margin-top:26px">Where the last 24 hours went <small>${plural(day24.length, 'run')}</small></h2><div class="split">${by
     .filter(b => b[1])
     .map(([l, v]) => `<i style="--c:${CSS[l]};--f:${v}"></i>`)
     .join(
       '',
     )}</div><div style="display:flex;flex-wrap:wrap;gap:8px 22px">${by.map(([l, v]) => `<span class="muted" style="display:flex;align-items:center;gap:8px"><i style="width:8px;height:8px;border-radius:50%;background:${CSS[l]}"></i>${esc(NAME[l])} <b style="color:var(--ink);font-weight:620">${v}</b></span>`).join('')}</div></section>`
      : empty(
          'No runs recorded yet',
          'Once your agents log when they start and stop, this page shows the night shift, the last 7 days and the replay.',
          'Copy the run tracking prompt',
          PROMPTS.runs,
        )
  }
  ${DATA.capacity.length ? '<section class="card glass" style="grid-column:span 12"><div id="qg"></div></section>' : empty('AI left', 'Track how much of each AI plan is left this week, so nothing stops halfway.', 'Copy the setup prompt', PROMPTS.ai)}</div>`
  if (el._h === html && el.firstChild) return DATA.capacity.length && quotaGraph($('#qg'))
  el._h = html
  el.innerHTML = html
  wireCopy(el)
  el.querySelectorAll('[data-a]').forEach(b => (b.onclick = () => pick(BY.get(b.dataset.a))))
  el.querySelectorAll('[data-w]').forEach(b => (b.onclick = wt[+b.dataset.w].f))
  const rep = $('#rep'),
    ra = $('#rall'),
    rp = $('#rply')
  if (rep)
    rep.onclick = () => {
      go({ view: 'agents', lane: null })
      setT(n0)
      play(true)
    }
  if (ra)
    ra.onclick = () => {
      ra.closest('.brief').classList.add('all')
      ra.remove()
    }
  if (rp)
    rp.onclick = () => {
      pick(CHIEF)
      $('#msg').focus()
    }
  if ($('#hey')) writer($('#hey'), t => message(CHIEF, t), 140)
  qgw.disconnect()
  if (DATA.capacity.length) {
    quotaGraph($('#qg'))
    qgw.observe($('#qg'))
  }
  el.querySelectorAll('[data-d]').forEach(b => {
    const d = DATA.days.find(q => q.date === b.dataset.d)
    if (!d) return
    b.onpointerenter = b.onfocus = () => {
      const r = b.querySelector('i').getBoundingClientRect()
      tip(
        `<b>${new Date(d.date + 'T12:00').toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' })}</b><br>${d.ok} finished, ${d.failed} failed`,
        r.left + r.width / 2,
        r.top - 28,
      )
    }
    b.onpointerleave = b.onblur = () => tip()
  })
}
const DEVICE = {
  desktop:
    '<svg class="dev" viewBox="17 4 58 50"><rect x="18" y="14" width="54" height="34" rx="7"/><path d="M28 40h8M42 40h4M52 40h2"/><circle cx="63" cy="40" r="1.5"/></svg>',
  mini: '<svg class="dev" viewBox="15 4 60 50"><rect x="16" y="24" width="58" height="18" rx="6"/><circle cx="65" cy="33" r="1.5"/></svg>',
  phone: '<svg class="dev" viewBox="31 2 60 56"><rect x="32" y="3" width="26" height="54" rx="6"/><path d="M42 51h6"/></svg>',
  laptop: '<svg class="dev" viewBox="9 4 72 50"><rect x="20" y="12" width="50" height="32" rx="4"/><path d="M10 49h70"/></svg>',
  server:
    '<svg class="dev" viewBox="17 4 58 50"><rect x="18" y="8" width="54" height="13" rx="4"/><rect x="18" y="25" width="54" height="13" rx="4"/><rect x="18" y="42" width="54" height="11" rx="4"/><circle cx="26" cy="14.500" r="1.500"/><circle cx="26" cy="31.500" r="1.500"/></svg>',
}
function machines() {
  const el = $('#v-machines'),
    M0 = DATA.machines.filter(m => m.jobs.length),
    rest = DATA.machines.filter(m => !m.jobs.length),
    light = (ok, t) =>
      `<div class="stt${ok === undefined ? ' muted' : ''}"><i ${ok === undefined ? 'class="ho"' : `style="--c:var(${ok ? '--ok' : '--bad'})"`}></i>${esc(t)}</div>`
  const jobOk = j => j.ok !== false,
    html = `<div class="bento">${M0.map(m => {
      const ok = m.jobs.filter(jobOk).length
      return `<section class="card glass mach" style="grid-column:span 12"><h2>${esc(m.name)} <small>Checked ${fmt(AT)}</small></h2>${m.about ? `<p>${esc(m.about)}</p>` : ''}
  <div class="lap"><div class="scr">${m.jobs
    .slice(0, 20)
    .map(j => {
      const n = BY.get(j.agent),
        t = n ? 'button' : 'div'
      return `<${t}${n ? ` data-a="${n.id}"` : ''}><i class="av" ${n ? `data-orb="${n.id}"` : 'data-shape="3"'}></i>${esc(n?.name || j.name)}<small>${j.running ? 'Running' : j.ok === undefined ? esc(j.note || 'On a schedule') : j.ok ? 'Last run fine' : 'Last run failed'}</small></${t}>`
    })
    .join('')}</div><div class="base"></div></div>${m.jobs.some(j => j.ok !== undefined || j.running) ? light(ok === m.jobs.length, `${ok} of ${m.jobs.length} healthy`) : light(undefined, `${plural(m.jobs.length, 'job')} on a schedule`)}</section>`
    }).join(
      '',
    )}${rest.map(m => `<section class="card glass mach c4">${DEVICE[m.kind || 'desktop']}<h2>${esc(m.name)}</h2><p>${esc(m.about || '')}</p>${light(m.ok, m.status || (m.ok === undefined ? 'Not reporting' : m.ok ? 'Online' : 'Offline'))}</section>`).join('')}${DATA.machines.length ? '' : empty('No machines yet', 'Show the laptops, minis, servers and phones your agents run on.', 'Copy the setup prompt', PROMPTS.machines)}</div>`
  if (el._h === html.replace(/Checked [^<]*/, '')) return
  el._h = html.replace(/Checked [^<]*/, '')
  el.innerHTML = html
  wireCopy(el)
  orbDirty = panesDirty = true
  el.querySelectorAll('[data-a]').forEach(b => (b.onclick = () => pick(BY.get(b.dataset.a))))
}

// ---------- navigation ----------
function turn(d) {
  const i = LANES.indexOf(S.lane)
  go({ lane: LANES[(i + d + LANES.length) % LANES.length], page: 0, dir: d })
}
let BOOK = null,
  bookKey = ''
let picked = false
const loadBook = async force => {
  try {
    const b = await api('goals'),
      k = JSON.stringify(b)
    if (k === bookKey && !force) return
    BOOK = b
    bookKey = k
  } catch {
    return
  }
  // Until you pick a level yourself, open the first one that has goals.
  const first = picked ? S.goal : ['week', 'month', 'year'].find(l => BOOK.goals.some(g => g.level === l && g.period >= BOOK.now[l])) || 'week'
  if (S.view !== 'goals') S.goal = first
  else if (first !== S.goal) go({ goal: first })
  else drawGoals()
}
const drawGoals = () =>
  goals($('#v-goals'), S.goal, {
    B: BOOK,
    BY,
    CSS,
    NAME,
    LANES,
    esc,
    small: small.matches,
    pick,
    copy,
    tip,
    fmt,
    prompts: PROMPTS,
    chief: CHIEF,
    go: l => go({ view: 'goals', goal: l }),
    touched: () => (orbDirty = panesDirty = true),
  })
const hash = () =>
  S.view === 'goals'
    ? '#goals/' + S.goal
    : S.view !== 'agents'
      ? '#' + S.view
      : S.lane
        ? '#agents/' + S.lane.toLowerCase() + (S.page ? '/' + (S.page + 1) : '')
        : '#agents'
function go(o, soft) {
  const v = S.view,
    g0 = S.goal
  if (o.goal) {
    S.goal = o.goal
    picked = true
  }
  if (o.lane && o.lane !== S.lane && o.dir === undefined && S.lane) o.dir = Math.sign(LANES.indexOf(o.lane) - LANES.indexOf(S.lane))
  S.dir = o.dir || 0
  if (o.view && o.view !== v) {
    if (!('lane' in o)) o.lane = o.view === 'agents' ? S.lane : null
    if (o.view !== 'agents') play(false)
  }
  Object.assign(S, { view: o.view ?? S.view, lane: o.lane === undefined ? S.lane : o.lane, page: o.page ?? (o.lane !== undefined ? 0 : S.page) })
  if (S.view !== 'agents') S.lane = null
  tip()
  S.hov = null
  if (S.view !== v) {
    if (S.view !== 'memory' && S.note) close()
    S.focus = null
    letGo()
    M.hn = -1
    stage.style.cursor = ''
    M.tz = 1
    M.zoom = 0.82
    M.in = 0
    M.tilt = small.matches ? 0.55 : 0.98
    M.x = M.y = undefined
    memIn()
    if (small.matches) close()
  }
  document.body.dataset.view = S.view
  $$('.tabs [data-view]').forEach(b => (b.dataset.view === S.view ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current')))
  $('#v-today').hidden = S.view !== 'today'
  $('#v-machines').hidden = S.view !== 'machines'
  $('#v-goals').hidden = S.view !== 'goals'
  $('#seg').innerHTML =
    S.view === 'agents'
      ? `<button role="tab" aria-selected="${!S.lane}" data-l="">${small.matches ? 'All' : 'Everyone'}</button>` +
        LANES.map(l => `<button role="tab" aria-selected="${S.lane === l}" data-l="${l}" style="--c:${CSS[l]}"><i></i>${esc(NAME[l])}</button>`).join(
          '',
        )
      : S.view === 'goals'
        ? LEVELS.map(l => `<button role="tab" aria-selected="${S.goal === l}" data-gl="${l}">${l[0].toUpperCase() + l.slice(1)}</button>`).join('')
        : `<button role="tab" aria-selected="true">${{ today: 'Today', memory: 'Memory', machines: 'Machines' }[S.view]}</button>`
  $$('#seg [data-gl]').forEach(b => (b.onclick = () => go({ view: 'goals', goal: b.dataset.gl })))
  $$('#seg [data-l]').forEach(b => (b.onclick = () => go({ lane: b.dataset.l || null, page: 0 })))
  $('#seg [aria-selected=true]')?.scrollIntoView({ block: 'nearest', inline: 'center' })
  if (S.view !== v || soft) {
    side()
    list()
    if (S.view === 'today') today()
    if (S.view === 'machines') {
      $('#v-machines')._h = ''
      machines()
    }
    if (S.view === 'goals') {
      if (BOOK) drawGoals()
      loadBook()
    }
    requestAnimationFrame(ribbon)
  } else if (S.view === 'goals' && g0 !== S.goal) {
    drawGoals()
    $('#v-goals').scrollTop = 0
  }
  if (location.hash !== hash()) history[soft ? 'replaceState' : 'pushState'](null, '', hash())
  orbDirty = panesDirty = true
  layout()
}
function route() {
  const [v, l, p] = location.hash.slice(1).split('/')
  const lane = LANES.find(q => q.toLowerCase() === l) || null
  go(
    {
      view: DATA.tabs.includes(v) ? v : DATA.tabs.includes('agents') ? 'agents' : DATA.tabs[0],
      goal: v === 'goals' && LEVELS.includes(l) ? l : undefined,
      lane,
      page: lane ? clamp((+p || 1) - 1, 0, PODS[lane].length - 1) : 0,
    },
    true,
  )
}
addEventListener('popstate', route)
$$('.tabs [data-view]').forEach(b => (b.onclick = () => go({ view: b.dataset.view, lane: null })))
$('.brand').onclick = () => go({ view: DATA.tabs.includes('agents') ? 'agents' : DATA.tabs[0], lane: null })

// ---------- jump palette ----------
let items = [],
  at = 0
const parseT = q => {
  const m = q.match(/^(?:at |who (?:ran|was working) at )?(\d{1,2})(?::(\d\d))?\s*(am|pm)$/i)
  if (!m) return null
  let h = (+m[1] % 12) + (/pm/i.test(m[3]) ? 12 : 0)
  const d = new Date(AT)
  d.setHours(h, +(m[2] || 0), 0, 0)
  let t = +d
  if (t > AT) t -= 864e5
  const nr = DATA.runs.filter(r => r[1] > t - 6e5 && r[1] < t + 12e5).sort((a, b) => Math.abs(a[1] - t) - Math.abs(b[1] - t))[0]
  return nr ? Math.max(t, nr[1] + 3e4) : t
}
function find(q) {
  q = q.trim().toLowerCase()
  const t = parseT(q),
    out = []
  if (t !== null) {
    const k = [...working(t)].map(i => BY.get(i).name)
    cache.t = -1
    out.push({
      b: 'Go to ' + When(t),
      s: k.length ? k.slice(0, 3).join(', ') + ' working' : 'Nobody was working',
      c: '#fff',
      f: () => {
        go({ view: 'agents', lane: null })
        play(false)
        setT(t)
      },
    })
  }
  const jumps = [
    [
      'Replay the last 24 hours',
      'Watch the day happen',
      () => {
        go({ view: 'agents', lane: null })
        setT(T0)
        play(true)
      },
    ],
    [
      'Back to now',
      'Leave the replay',
      () => {
        play(false)
        setT(null)
      },
    ],
    ...DATA.tabs.map((v, i) => [v[0].toUpperCase() + v.slice(1), 'View ' + (i + 1), () => go({ view: v, lane: null })]),
  ].map(([b, s, f]) => ({ b, s, f, c: 'rgba(255,255,255,.5)' }))
  const lanes = LANES.map(l => ({ b: NAME[l], s: plural(count(l), 'agent'), c: CSS[l], f: () => go({ view: 'agents', lane: l, page: 0 }) })),
    ag = AGENTS.map(n => ({
      b: n.name,
      s:
        (n.lane === 'Top' ? '' : NAME[n.lane] + ', ') +
        status(n)
          .toLowerCase()
          .replace(/ (am|pm)/, m => m.toUpperCase()),
      c: CSS[n.lane],
      x: n.job + ' ' + n.tools.join(' ') + ' ' + shape(n),
      f: () => {
        if (S.view === 'agents' && n.lane !== 'Top') go({ lane: n.lane, page: n.pod })
        pick(n)
      },
    })),
    mem = MEM.map(m => ({
      b: m.name + ' notes',
      s: m.n.toLocaleString('en-US') + ' notes',
      c: CSS[m.lane],
      f: () => {
        go({ view: 'memory' })
        focusMem(m.i)
      },
    }))
  if (!q) return [...jumps.slice(0, 1), ...lanes, ...jumps.slice(2), ...ag.slice(0, 3)]
  const raw = $('#palq').value.trim(),
    hitN = AGENTS.filter(n => q.replace(/^@/, '').startsWith(n.name.toLowerCase() + ' ')).sort((a, b) => b.name.length - a.name.length)[0],
    rest = hitN
      ? raw
          .replace(/^@/, '')
          .slice(hitN.name.length + 1)
          .replace(/^[:,]?\s*/, '')
      : ''
  const askI =
    q.length < 3 || t !== null
      ? []
      : hitN && rest.length > 2
        ? [
            {
              b: 'Write to ' + hitN.name,
              s: rest,
              c: CSS[hitN.lane],
              f: () => {
                pick(hitN)
                message(hitN, rest)
              },
            },
          ]
        : CHIEF.kind !== 'chief'
          ? []
          : [
              {
                b: 'Write to ' + CHIEF.name,
                s: raw,
                c: CSS.Top,
                f: () => {
                  pick(CHIEF)
                  message(CHIEF, raw)
                },
              },
            ]
  const sc = i => {
    const b = i.b.toLowerCase()
    return b.startsWith(q) ? 0 : b.includes(' ' + q) ? 1 : b.includes(q) ? 2 : ((i.x || '') + ' ' + i.s).toLowerCase().includes(q) ? 3 : 9
  }
  const nts =
      q.length > 2
        ? NL.filter(n => n.title.toLowerCase().includes(q))
            .slice(0, 5)
            .map(n => ({ b: n.title, s: 'Note, ' + MEM[n.a].name, c: CSS[MEM[n.a].lane], f: () => openNote(n.id) }))
        : [],
    found = [...lanes, ...ag, ...jumps, ...mem, ...nts]
      .map(i => [sc(i), i])
      .filter(i => i[0] < 9)
      .sort((a, b) => a[0] - b[0])
      .map(i => i[1])
      .slice(0, 8),
    first = (hitN && rest.length > 2) || q.split(/\s+/).length > 3
  return first ? [...out, ...askI, ...found] : [...out, ...found, ...askI]
}
function drawPal() {
  const r = $('#palr')
  r.innerHTML = items.length
    ? items
        .map(
          (i, k) =>
            `<button class="pi" id="pi${k}" role="option" aria-selected="${k === at}" style="--c:${i.c}"><i></i><b>${esc(i.b)}</b><span>${esc(i.s)}</span></button>`,
        )
        .join('')
    : '<p class="none">Nothing by that name. Try an agent, a unit or a time like 2 am.</p>'
  ;[...r.querySelectorAll('.pi')].forEach((b, k) => {
    b.onclick = () => runPal(k)
    b.onpointermove = () => {
      if (at !== k) {
        at = k
        mark()
      }
    }
  })
  mark()
}
function mark() {
  $$('.pi').forEach((b, k) => b.setAttribute('aria-selected', k === at))
  $('#palq').setAttribute('aria-activedescendant', 'pi' + at)
  $('#pi' + at)?.scrollIntoView({ block: 'nearest' })
}
function runPal(k) {
  const i = items[k]
  pal(false)
  i?.f()
}
let back = null
function pal(on) {
  $('#veil').hidden = !on
  if (on) {
    back = document.activeElement
    $('#palq').value = ''
    items = find('')
    at = 0
    drawPal()
    $('#palq').focus()
  } else back?.focus?.()
}
$('#ask').onclick = () => pal(true)
$('#veil').onpointerdown = e => {
  if (e.target.id === 'veil') pal(false)
}
$('#palq').oninput = e => {
  items = find(e.target.value)
  at = 0
  drawPal()
}
$('#palq').onkeydown = e => {
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault()
    at = (at + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % Math.max(1, items.length)
    mark()
  }
  if (e.key === 'Enter') {
    e.preventDefault() // or the button that gets the focus back would open this again
    runPal(at)
  }
  if (e.key === 'Tab') e.preventDefault()
}

// ---------- glass and light ----------
const glass = () => document.body.style.setProperty('--gt', (0.3 + 0.56 * S.tint).toFixed(2))
glass()
const pop = $('#pop'),
  tune = $('#tune')
tune.onclick = () => {
  const on = pop.hidden
  pop.hidden = !on
  tune.setAttribute('aria-expanded', on)
  if (!on) return
  pop.innerHTML = `<label>Glass<input id="tint" type="range" min="0" max="1" step=".01" value="${S.tint}"><span class="e"><span>Clear</span><span>Tinted</span></span></label><label>Sky<input id="skyh" type="range" min="0" max="24" step=".1" value="${S.sky ?? skyHour(skyT)}"><span class="e"><span>Midnight</span><span>Noon</span><span>Midnight</span></span></label><button class="cta" style="justify-content:center;height:40px" id="skyoff">Follow the clock</button>`
  $('#tint').oninput = e => {
    S.tint = +e.target.value
    save('hqTint', S.tint)
    glass()
    stir()
  }
  $('#skyh').oninput = e => {
    S.sky = +e.target.value
    stir()
  }
  $('#skyoff').onclick = () => {
    S.sky = null
    stir(3000)
    pop.hidden = true
    tune.setAttribute('aria-expanded', false)
  }
}
addEventListener('pointerdown', e => {
  if (!pop.hidden && !pop.contains(e.target) && !tune.contains(e.target)) {
    pop.hidden = true
    tune.setAttribute('aria-expanded', false)
  }
})
addEventListener('keydown', e => {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault()
    return pal($('#veil').hidden)
  }
  if (e.key === 'Escape') {
    if (!$('#veil').hidden) return pal(false)
    if (!$('#make').hidden) return maker(false)
    if (!qpop.hidden) return quotaPop(false)
    if (!pop.hidden) {
      pop.hidden = true
      return
    }
    if (S.sel || S.note) return close()
    if (S.mq) {
      S.mq = ''
      return search()
    }
    if (S.focus !== null) return focusMem(null)
    if (S.lane) return go({ lane: null })
    if (S.t !== null) {
      play(false)
      return setT(null)
    }
  }
  if (e.metaKey || e.ctrlKey || e.altKey || /INPUT|TEXTAREA/.test(document.activeElement?.tagName) || !$('#veil').hidden || !$('#make').hidden) return
  const v = DATA.tabs[e.key - 1]
  if (v) return go({ view: v, lane: null })
  if (e.key === '/') {
    e.preventDefault()
    return pal(true)
  }
  if (S.view !== 'agents') return
  if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
    const d = e.key === 'ArrowRight' ? 1 : -1
    S.lane ? turn(d) : go({ lane: LANES[d > 0 ? 0 : LANES.length - 1], page: 0 })
  }
  if (S.lane && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
    const p = clamp(S.page + (e.key === 'ArrowDown' ? 1 : -1), 0, PODS[S.lane].length - 1)
    if (p !== S.page) {
      e.preventDefault()
      go({ page: p, dir: Math.sign(p - S.page) })
    }
  }
  if (e.key === ' ' && !/BUTTON/.test(document.activeElement?.tagName)) {
    e.preventDefault()
    play()
  }
})

// ---------- frame ----------
let orbDirty = true,
  panesDirty = true,
  orbEls = [],
  paneEls = [],
  buf = new Float32Array(12 * 6 * 64 * 90),
  bn = 0,
  skyT = Date.now(),
  prev = performance.now(),
  T = 0,
  hushA = 0
const skyHour = t => {
  const d = new Date(t)
  return d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600
}
const vtx = (x, y, s, u, c, a, w, p) => {
  buf[bn++] = x
  buf[bn++] = y
  buf[bn++] = s
  buf[bn++] = u
  buf[bn++] = c[0]
  buf[bn++] = c[1]
  buf[bn++] = c[2]
  buf[bn++] = a
  buf[bn++] = p
  buf[bn++] = w
  buf[bn++] = 0
  buf[bn++] = 0
}
function line(pts, c, a, w, pulse = 0) {
  // pts in css px
  if (a < 0.008) return
  const d = G.d,
    hw = (w * d) / 2,
    e = hw + 1.5,
    n = pts.length
  if (bn + n * 72 > buf.length) return
  let px, py, qx, qy
  for (let i = 0; i < n; i++) {
    const p = pts[i],
      q = pts[Math.min(n - 1, i + 1)],
      o = pts[Math.max(0, i - 1)]
    let tx = q[0] - o[0],
      ty = q[1] - o[1],
      l = Math.hypot(tx, ty) || 1
    const nx = (-ty / l) * e,
      ny = (tx / l) * e,
      X1 = p[0] * d + nx,
      Y1 = p[1] * d + ny,
      X2 = p[0] * d - nx,
      Y2 = p[1] * d - ny
    if (i) {
      const u0 = (i - 1) / (n - 1),
        u1 = i / (n - 1)
      vtx(px, py, 1, u0, c, a, hw, pulse)
      vtx(qx, qy, -1, u0, c, a, hw, pulse)
      vtx(X1, Y1, 1, u1, c, a, hw, pulse)
      vtx(X1, Y1, 1, u1, c, a, hw, pulse)
      vtx(qx, qy, -1, u0, c, a, hw, pulse)
      vtx(X2, Y2, -1, u1, c, a, hw, pulse)
    }
    px = X1
    py = Y1
    qx = X2
    qy = Y2
  }
}
const bez = (a, b, c, d, n = 24) => {
  const o = []
  for (let i = 0; i <= n; i++) {
    const t = i / n,
      u = 1 - t,
      p = u * u * u,
      q = 3 * u * u * t,
      r = 3 * u * t * t,
      s = t * t * t
    o.push([a[0] * p + b[0] * q + c[0] * r + d[0] * s, a[1] * p + b[1] * q + c[1] * r + d[1] * s])
  }
  return o
}
const arc = (x, y, r, a, b, n = 48) => {
  const o = []
  for (let i = 0; i <= n; i++) {
    const t = a + ((b - a) * i) / n
    o.push([x + Math.cos(t) * r, y + Math.sin(t) * r])
  }
  return o
}
const WH = [0.86, 0.91, 1],
  P0 = 1200
const eyes = (n, sx, sy, dt, mood) => {
  // where a face looks, and whether it blinks
  const b = mood
  let yw, pt
  if (mouse.on && !calm.matches) {
    const dx = mouse.x - sx,
      dy = mouse.y - sy,
      d = Math.hypot(dx, dy)
    yw = (dx / (d + 160)) * 0.8
    pt = (dy / (d + 160)) * (dy < 0 ? 0.46 : 0.6)
  } else {
    yw = Math.sin(T * 0.5 + n.seed * 20) * 0.35
    pt = Math.cos(T * 0.37 + n.seed * 11) * 0.16
  }
  return [yw, pt]
}
const blink = n => {
  if (calm.matches) return 1
  const c = 3.2 + n.seed * 4,
    p = (T + n.seed * 31) % c
  return p < 0.13 ? 0.12 : 1
}
const push = (arr, x, y, r, n, a, yw, pt, op, run, ring) => {
  const d = G.d,
    c = n.rgb
  arr.push(
    x * d,
    y * d,
    r * d,
    n.shape,
    c[0],
    c[1],
    c[2],
    a,
    yw,
    pt,
    op,
    run,
    ring,
    n.seed,
    n.state === 'broken' ? 2 : n.state === 'retrying' ? 1 : 0,
    n.state === 'off' ? 1 : 0,
  )
}

// Phones: pages that scroll use plain CSS glass and still pictures of the agents, so nothing trails behind your finger.
// The sky behind them rests until something on screen really changes.
const SHOT = new Map()
let shots = [],
  wake = 0,
  drawn = 0,
  rolled = -1e4
const stir = (ms = 1500) => (wake = Math.max(wake, performance.now() + ms)),
  rolling = () => performance.now() - rolled < 400
document.addEventListener('scroll', () => (rolled = performance.now()), { capture: true, passive: true })
document.addEventListener(
  'touchmove',
  e => {
    if (e.target.closest?.('.page,#drawer')) rolled = performance.now()
  },
  { passive: true },
)
small.addEventListener('change', () => {
  $$('.av>canvas').forEach(c => c.remove())
  orbDirty = panesDirty = true
})
function still(o) {
  const n = o.n || { shape: +o.sh, rgb: [0.42, 0.47, 0.58], seed: +o.sh / 7, state: 'ok', id: 's' + o.sh },
    R = o.e.offsetWidth / 2
  if (!R) return
  const on = o.n && working().has(n.id),
    r = R * (o.big ? 0.72 : 0.92),
    ring = n === CHIEF && R > 30 ? 1 : 0,
    key = [n.id, n.state, on ? 1 : 0, R].join()
  if (o.e._k === key && o.e.firstChild) return
  let m = SHOT.get(key)
  if (!m) {
    const d = Math.min(3, devicePixelRatio || 1),
      E = on || ring || n.state === 'broken' || n.state === 'retrying' ? 2.12 : 1.28,
      px = Math.ceil(r * E * 2 * d),
      a = [],
      D0 = G.d
    push(a, px / 2 / D0, px / 2 / D0, (r * d) / D0, n, 1, (n.seed - 0.5) * 0.5, 0.06, n.state === 'off' ? 0.05 : on ? 1 : 0.84, on ? 0.9 : 0, ring)
    const c = G.shot(new Float32Array(a), px, d)
    if (!c) return
    SHOT.set(key, (m = { c, w: px / d }))
    if (SHOT.size > 260) SHOT.delete(SHOT.keys().next().value)
  }
  const c = document.createElement('canvas')
  c.width = c.height = m.c.width
  c.getContext('2d').drawImage(m.c, 0, 0)
  c.style.width = c.style.height = m.w + 'px'
  o.e.replaceChildren(c)
  o.e._k = key
  return true
}
function tick(now) {
  requestAnimationFrame(tick)
  const raw = (now - prev) / 1e3
  prev = now
  if (!G) return
  const lite = small.matches
  if (lite) {
    if (panesDirty || orbDirty) stir(700)
    if (drawn && shots.length) {
      const t = performance.now()
      while (shots.length && performance.now() - t < 5) {
        const o = shots.shift()
        if (o.e.isConnected) still(o)
      }
    }
    if (
      ((S.view !== 'agents' && S.view !== 'memory') || S.sel || S.note || !$('#veil').hidden) &&
      !S.playing &&
      now > wake &&
      (rolling() || now - drawn < 5000)
    )
      return
    drawn = now
  }
  const dt = Math.min(raw, 0.034)
  T += dt
  if (raw < 0.2) {
    slow = slow * 0.96 + raw * 0.04
    if (T > 4 && slow > (lite ? 0.037 : 0.045) && scale > 1) {
      scale = Math.max(1, scale - 0.5)
      slow = 0
      T = 1
      G.size(W, Hh, scale)
    }
  }
  if (S.playing) {
    const t = S.t + raw * 45 * 6e4
    if (t >= AT) {
      play(false)
      setT(null)
    } else setT(t)
  }
  const w = working(),
    quiet = calm.matches
  // read the page first
  if (panesDirty) {
    paneEls = $$('.glass')
      .filter(e => !lite || !e.closest('.page'))
      .map(e => ({ e, r: parseFloat(getComputedStyle(e).borderRadius) || 0, f: e.closest('[data-fade]'), s: e.closest('.page') }))
    panesDirty = false
  }
  if (orbDirty) {
    orbEls = $$('[data-orb],[data-shape]').map(e => ({
      e,
      n: BY.get(e.dataset.orb),
      sh: e.dataset.shape,
      box: e.closest('.scroll'),
      big: 'big' in e.dataset,
      o: { run: 0, op: 1 },
    }))
    if (lite) {
      shots = orbEls
      orbEls = []
    }
    orbDirty = false
  }
  corner()
  const spotOf = e => {
    const r = e.getBoundingClientRect()
    return { left: r.left - OX, top: r.top - OY, right: r.right - OX, bottom: r.bottom - OY, width: r.width, height: r.height }
  }
  const boxes = new Map(),
    box = e => {
      if (!e) return null
      if (!boxes.has(e)) {
        const r = spotOf(e)
        boxes.set(e, [r.left, r.top, r.right, r.bottom])
      }
      return boxes.get(e)
    }
  const sheet = (!!S.sel || !!S.note) && small.matches,
    panes = []
  for (const p of paneEls) {
    if (!p.e.isConnected) {
      panesDirty = true
      continue
    }
    if (sheet && p.e.id !== 'drawer') continue
    const r = spotOf(p.e)
    if (!r.width || r.bottom < 0 || r.top > Hh) continue
    const op = p.f ? +getComputedStyle(p.f).opacity : 1
    const c = p.s && box(p.s)
    panes.push({
      x: r.left,
      y: r.top,
      w: r.width,
      h: r.height,
      r: p.r,
      a: op,
      clip: c ? [c[1], c[3]] : null,
      tint: sheet ? 0.8 : mix(0.2, 0.84, S.tint) * (p.e.classList.contains('turn') || p.e.classList.contains('round') ? 0.85 : 1),
      bez: r.height < 60 ? 15 : 24,
    })
  }
  const front = new Map()
  for (const o of orbEls) {
    if (!o.e.isConnected) {
      orbDirty = true
      continue
    }
    if (sheet && !o.e.closest('#drawer')) continue
    if (o.box?.id === 'list' && $('#side').classList.contains('thin')) continue
    const r = spotOf(o.e)
    if (!r.width) continue
    const c = o.box ? box(o.box) : null
    if (c && (r.bottom < c[1] || r.top > c[3])) continue
    if (r.bottom < 0 || r.top > Hh || r.right > W + 60) continue
    const n = o.n || { shape: +o.sh, rgb: [0.42, 0.47, 0.58], seed: +o.sh / 7, state: 'ok' },
      R = r.width / 2,
      x = r.left + R,
      y = r.top + R,
      [yw, pt] = eyes(n, x, y, dt),
      on = o.n && w.has(n.id)
    o.o.run = mix(o.o.run, on ? 1 : 0, 1 - Math.exp(-dt * 6))
    const ta = n.state === 'off' ? 0.05 : on ? 1 : S.t !== null && o.box?.id === 'list' ? 0.28 : 0.84
    o.o.op = mix(o.o.op, ta, 1 - Math.exp(-dt * 9))
    const key = o.e.closest('#drawer') && small.matches ? 'top' : o.box ? o.box.id || 'b' : 'free'
    if (!front.has(key)) front.set(key, { clip: c, orbs: [] })
    push(
      front.get(key).orbs,
      x,
      y,
      R * (o.big ? 0.72 : 0.92),
      n,
      1,
      yw,
      pt,
      o.o.op * blink(n),
      o.o.run * (R > 20 ? 1 : 0.8),
      n === CHIEF && R > 30 ? 1 : 0,
    )
  }
  // light
  const want = S.sky !== null ? null : (S.t ?? Date.now())
  let hour
  if (want === null) {
    hour = S.sky
    const d = new Date(skyT)
    d.setHours(0, 0, 0, 0)
    skyT = +d + S.sky * HOUR
  } else {
    let d = want - skyT
    if (Math.abs(d) > 864e5) {
      skyT = want - (d % 864e5)
      d = want - skyT
    }
    skyT += d * (S.playing || scrub ? 1 - Math.exp(-dt * 14) : 1 - Math.exp(-dt * 3.2))
    hour = skyHour(skyT)
  }
  const el = (Math.cos(((hour - 11.95) / 24) * Math.PI * 2) - 0.346) / 0.654,
    night = clamp((-0.08 - el) / 0.67, 0, 1),
    hush = (hushA = mix(hushA, S.view === 'memory' ? 1 : 0, quiet ? 1 : 1 - Math.exp(-dt * 2.6))),
    dim = mix(mix(0.72, 0.64, clamp(el / 0.6, 0, 1)), S.view === 'agents' ? 0.84 : 0.98, night) * mix(1, 0.56, hush)
  par[0] = mix(par[0], quiet || !mouse.on ? 0 : (mouse.x / W) * 2 - 1, 1 - Math.exp(-dt * 3))
  par[1] = mix(par[1], quiet || !mouse.on ? 0 : (mouse.y / Hh) * 2 - 1, 1 - Math.exp(-dt * 3))
  // bodies
  const vis = []
  bn = 0
  for (const n of N) {
    const b = n.b
    if (b.wait > 0) b.wait -= dt
    else if (!quiet) {
      const k = b.k,
        c = 2 * Math.sqrt(k) * 0.78
      for (const [p, v, t] of [
        ['x', 'vx', 'tx'],
        ['y', 'vy', 'ty'],
        ['z', 'vz', 'tz'],
      ]) {
        b[v] += ((b[t] - b[p]) * k - b[v] * c) * dt
        b[p] += b[v] * dt
      }
      b.vr += ((b.tr * (1 + b.hv * 0.13) - b.r) * 170 - b.vr * 20) * dt
      b.r += b.vr * dt
      b.a = mix(b.a, b.ta, 1 - Math.exp(-dt * (b.ta ? 7 : 5)))
    } else {
      b.r = b.tr
    }
    const on = w.has(n.id)
    b.run = mix(b.run, on ? 1 : 0, 1 - Math.exp(-dt * (on ? 14 : S.playing ? 2.4 : 6)))
    b.hv = mix(b.hv, S.hov === n || S.sel === n ? 1 : 0, 1 - Math.exp(-dt * 14))
    const op = n.state === 'off' ? 0.05 : on ? 1 : S.t !== null ? 0.3 : 0.84
    b.open = mix(b.open, S.hov === n ? 1 : op, 1 - Math.exp(-dt * 9))
    const s = P0 / (P0 - Math.min(b.z, 1000)),
      fl = quiet ? 0 : Math.sin(T * 0.8 + n.seed * 30) * (b.r > 15 ? 2.4 : 1.1)
    b.sx = L.cx + (b.x - L.cx) * s - par[0] * (b.z * 0.06 + b.r * 0.12)
    b.sy = L.cy + (b.y - L.cy) * s + fl - par[1] * (b.z * 0.05 + b.r * 0.1)
    b.sr = Math.max(0.5, b.r * s * (1 + b.run * (b.tr < 14 ? 0.34 : 0.05)))
    if (b.a > 0.01) vis.push(n)
  }
  const at0 = n => [n.b.sx, n.b.sy]
  if (S.view === 'agents') {
    const hot = S.hov && !S.lane ? S.hov : null
    if (O) {
      const C = at0(CHIEF),
        k = CHIEF.b.a
      for (const [l, a, z] of arcs) {
        const h = HEAD(l),
          H = at0(h),
          hi = hot && (hot === h || hot.lane === l),
          c = RGB[l],
          th = h.th,
          dx = Math.cos(th),
          dy = Math.sin(th),
          q = O.R,
          live = N.some(n => n.lane === l && w.has(n.id))
        line(arc(O.cx, O.cy, q + 23, a - 0.03, z + 0.03, 60), WH, (hi ? 0.85 : 0.42) * k, 1.2)
        line(
          bez(C, [C[0] + dx * q * 0.2, C[1] + dy * q * 0.2], [H[0] - dx * q * 0.1, H[1] - dy * q * 0.1], H, 18),
          WH,
          (hi ? 0.8 : 0.4) * h.b.a,
          1.3,
          live ? 0.3 + h.seed : 0,
        )
        for (const n of crew(l)) {
          if (n.b.a < 0.02) continue
          const E = at0(n),
            ex = Math.cos(n.th),
            ey = Math.sin(n.th),
            me = hot === n
          line(
            bez(H, [H[0] + dx * q * 0.2, H[1] + dy * q * 0.2], [E[0] - ex * q * 0.27, E[1] - ey * q * 0.27], E),
            me || n.b.run > 0.1 ? WH : WH,
            (me ? 0.95 : n.state === 'off' ? 0.12 : mix(hi ? 0.5 : 0.27, 0.8, n.b.run)) * n.b.a,
            me ? 1.8 : 1.1,
            n.b.run > 0.15 ? 0.1 + n.seed : 0,
          )
        }
        const ld = parts[l]?._lead
        if (ld) {
          line(
            [
              [ld[0], ld[1]],
              [ld[2], ld[3]],
            ],
            WH,
            0.6 * k,
            1.2,
          )
        }
      }
      if (parts.work?._ids?.length && parts.work.isConnected) {
        const x = L.x + 236,
          y0 = L.y + 6
        parts.work._ids.forEach((n, i) => {
          const E = at0(n),
            y = y0 + 52 + i * 28,
            dx = E[0] - x
          const d = Math.hypot(E[0] - x, E[1] - y),
            r = n.b.sr * (n === CHIEF ? 1.75 : 1.2),
            F = [E[0] - ((E[0] - x) / d) * r, E[1] - ((E[1] - y) / d) * r]
          line(bez([x, y], [x + dx * 0.3, y], [x + dx * 0.55, mix(y, F[1], 0.55)], F, 30), WH, 0.75 * n.b.a, 1.4, 0.2 + n.seed)
        })
      }
    } else if (S.lane) {
      const h = HEAD(S.lane),
        H = at0(h)
      for (const t of tags) {
        const n = t.n,
          E = at0(n)
        if (t.wait > 0) t.wait -= dt
        else {
          const k = quiet ? 1 : 0
          t.vx += ((t.tx - t.x) * 74 - t.vx * 12.5) * dt
          t.vy += ((t.ty - t.y) * 74 - t.vy * 12.5) * dt
          t.x += t.vx * dt
          t.y += t.vy * dt
          if (k) {
            t.x = t.tx
            t.y = t.ty
          }
          t.a = mix(t.a, 1, 1 - Math.exp(-dt * 6))
        }
        const me = S.hov === n || S.sel === n,
          a = n.b.a * (n.state === 'off' ? 0.3 : me ? 1 : 0.55)
        line(bez(H, [H[0] + (E[0] - H[0]) * 0.55, H[1] - 6], [E[0], E[1] + 70], E, 30), WH, a, me ? 1.9 : 1.3, n.b.run > 0.15 ? 0.1 + n.seed : 0)
        if (!small.matches)
          line(
            bez([E[0], E[1] - n.b.sr], [E[0], E[1] - n.b.sr - 34], [t.x, t.y + 46], [t.x, t.y], 26),
            WH,
            a * t.a,
            me ? 1.9 : 1.3,
            n.b.run > 0.15 ? 0.1 + n.seed : 0,
          )
      }
    }
  }
  if (S.view === 'memory') {
    if (BALL) {
      const k = quiet ? 1 : 1 - Math.exp(-dt * 5.5),
        c0 = $('#peek').hidden ? 0 : $('#peek').offsetHeight * 0.5 + 4
      M.lift = mix(M.lift, c0, k)
      M.x = L.cx
      M.y = cy0() - M.lift
      M.in = quiet ? 1 : Math.min(1, M.in + dt * 0.62)
      M.P = M.P.map((p, i) => mix(p, M.tP[i], k))
      M.zoom = Math.exp(mix(Math.log(M.zoom), Math.log(M.tz), k))
      if (M.ts !== null) {
        M.spin = mix(M.spin, M.ts, k)
        if (Math.abs(M.spin - M.ts) < 0.001) M.ts = null
      }
      if (M.tt !== null) {
        M.tilt = mix(M.tilt, M.tt, k)
        if (Math.abs(M.tilt - M.tt) < 0.001) M.tt = null
      }
      if (!F.size && !quiet) {
        M.spin += (M.vs + (M.idle ? 0.16 : 0)) * dt
        M.tilt = clamp(M.tilt + M.vt * dt, 0.08, Math.PI - 0.08)
        const d = Math.exp(-dt * 3.4)
        M.vs *= d
        M.vt *= d
      }
      let run = []
      for (let i = 0; i <= 160; i++) {
        const t = (i / 160) * Math.PI * 2,
          p = memPt(Math.cos(t) * 1.0, Math.sin(t) * 1.0)
        if (p[2] && p[2] < 6) run.push(p)
        if ((!p[2] || p[2] >= 6 || i === 160) && run.length) {
          if (run.length > 1) line(run, WH, (S.focus === null ? 0.5 : 0.12) * M.in, 1.2)
          run = []
        }
      }
    } else {
      if (!F.size && Math.abs(M.vx) + Math.abs(M.vy) > 8) {
        M.px += M.vx * dt
        M.py += M.vy * dt
        M.vx *= Math.exp(-dt * 5)
        M.vy *= Math.exp(-dt * 5)
        sync()
      }
      const own = S.focus === null || M.free
      M.x = mix(M.x ?? L.cx, L.cx + (own ? M.px : -fx()[0]), 1 - Math.exp(-dt * 5))
      M.y = mix(M.y ?? L.cy, cy0() + (own ? M.py : -fx()[1]), 1 - Math.exp(-dt * 5))
      M.zoom = quiet ? M.tz : mix(M.zoom, M.tz, 1 - Math.exp(-dt * 5))
      M.in = quiet ? 1 : Math.min(1, M.in + dt * 0.62)
      if (!F.size && !quiet) {
        M.spin += (M.vs + (!TOUCH.matches && S.focus === null && M.hov < 0 && M.hn < 0 && !S.note && !S.hits ? 0.022 : 0)) * dt
        M.vs *= Math.exp(-dt * 4)
      }
      const rg = (r, a, wd) => {
        const o = []
        for (let i = 0; i <= 120; i++) {
          const t = (i / 120) * Math.PI * 2
          o.push(memPt(Math.cos(t) * r, Math.sin(t) * r))
        }
        line(o, WH, a * M.in, wd)
      }
      rg(M.R + 0.035, 0.7, 1.4)
      rg(M.R + 0.06, 0.25, 1)
      rg(0.13, 0.45, 1.1)
    }
    const me = S.note && NB.get(S.note.id)
    if (me) {
      const p = at3(me.i),
        q = [...S.note.links, ...S.note.from].slice(0, 60)
      for (const id of q) {
        const o = NB.get(id)
        if (!o || o === me) continue
        const e = at3(o.i),
          up = 26 + Math.hypot(e[0] - p[0], e[1] - p[1]) * 0.28
        line(bez([p[0], p[1]], [p[0], p[1] - up], [e[0], e[1] - up], [e[0], e[1]], 26), WH, 0.5, 1.1, 0.2 + (o.i % 9) / 11)
      }
      line(arc(p[0], p[1], 11 + Math.sin(T * 2.4) * 1.2, 0, Math.PI * 2, 30), WH, 0.95, 1.5)
    }
    if (M.hn >= 0 && (!me || M.hn !== me.i)) {
      const p = at3(M.hn)
      line(arc(p[0], p[1], 9, 0, Math.PI * 2, 26), WH, 0.9, 1.4)
    }
    if (BALL && M.sel >= 0 && !me) {
      const p = at3(M.sel)
      if (p[2]) line(arc(p[0], p[1], 14 + Math.sin(T * 2.4) * 1.2, 0, Math.PI * 2, 34), WH, 0.95 * M.in, 1.6)
    }
    // The Chief is part of the map. He moves exactly as much as its centre does, and only springs when he first arrives.
    const c = memPt(0, 0, BALL ? 0 : 0.02),
      b = CHIEF.b,
      cy = c[1] - (BALL ? 0 : 10),
      cr = BALL ? clamp(20 * M.zoom * (c[2] || 1), 8, 74) : 30
    if (M.lx !== undefined) {
      b.x += c[0] - M.lx
      b.y += cy - M.ly
      b.sx += c[0] - M.lx
      b.sy += cy - M.ly
      b.r += cr - M.lr
      b.sr += cr - M.lr
    }
    Object.assign(b, { tx: c[0], ty: cy, tr: cr, ta: BALL && (S.focus !== null || !c[2]) ? 0 : 1 })
    M.lx = c[0]
    M.ly = cy
    M.lr = cr
  }
  // draw
  words = words.filter(q => q.ta > 0 || q.a > 0.01)
  for (const q of words) {
    const k = 1 - Math.exp(-dt * 6.5)
    q.x = mix(q.x, q.tx, k)
    q.y = mix(q.y, q.ty ?? q.y, k)
    q.s = mix(q.s, q.ts, k)
    q.a = mix(q.a, q.ta, 1 - Math.exp(-dt * (q.ta ? 5 : 8)))
  }
  vis.sort((a, b) => a.b.z - b.b.z)
  const orbs = []
  for (const n of vis) {
    const b = n.b,
      [yw, pt] = eyes(n, b.sx, b.sy, dt)
    b.yaw = mix(b.yaw, clamp(yw + b.vx * 0.0009, -1.1, 1.1), 1 - Math.exp(-dt * 9))
    b.pit = mix(b.pit, pt, 1 - Math.exp(-dt * 9))
    push(
      orbs,
      b.sx,
      b.sy,
      b.sr,
      n,
      b.a * (S.lane || n.state !== 'off' ? 1 : 0.8),
      b.yaw,
      b.pit,
      b.open * blink(n),
      b.run,
      (n === CHIEF && !S.lane) || (S.lane && n === HEAD(S.lane)) ? 1 : 0,
    )
  }
  G.frame({
    T,
    every: lite ? 0.2 : 0,
    hour,
    el,
    dim,
    blur: 3.4 + hush * 7,
    par,
    quiet,
    words: words.filter(q => q.tex).map(q => ({ tex: q.tex, x: q.x - par[0] * 5, y: q.y, w: q.w * q.s, h: q.h * q.s, a: q.a })),
    wires: buf.subarray(0, bn),
    orbs: new Float32Array(orbs),
    front: [...front.values()].map(f => ({ clip: f.clip, orbs: new Float32Array(f.orbs) })),
    panes,
    mem:
      S.view === 'memory'
        ? {
            x: M.x,
            y: M.y,
            s: memScale(),
            tilt: M.tilt,
            spin: M.spin,
            focus: S.focus ?? -1,
            hov: BALL ? -1 : M.hov,
            in: M.in,
            deep: BALL,
            P: M.P,
            cam: cam(),
            mid: rot(-M.P[0], -M.P[1], -M.P[2])[2],
          }
        : null,
  })
  // then write
  for (const t of tags)
    if (t.e) {
      t.w ||= t.e.offsetWidth
      t.h ||= t.e.offsetHeight
      const x = clamp(t.x - t.w / 2, L.x - 6, L.x + L.w - t.w + 6)
      t.e._x = t.x
      t.e._y = t.y
      t.e.style.transform = `translate(${x.toFixed(1)}px,${(small.matches ? t.y - 29 : t.y - t.h).toFixed(1)}px)`
      t.e.style.opacity = t.a.toFixed(3)
      t.e.classList.toggle('hv', S.hov === t.n)
    }
  if (S.view === 'agents')
    for (const n of S.lane ? [HEAD(S.lane), ...tags.map(t => t.n)] : N)
      if (n.hit) {
        const z = Math.max(1, (n.b.sr * 2) / 32, n.b.sr < 14 ? 0.85 : 1)
        if (n.hit._x === undefined || Math.hypot(n.b.sx - n.hit._x, n.b.sy - n.hit._y) > 1.5 || n.hit._z !== z.toFixed(1)) {
          n.hit._x = n.b.sx
          n.hit._y = n.b.sy
          n.hit._z = z.toFixed(1)
          n.hit.style.transform = `translate(${n.b.sx.toFixed(1)}px,${n.b.sy.toFixed(1)}px) scale(${z.toFixed(2)})`
        }
      }
  if (S.view === 'memory' && BALL) {
    const cb = CHIEF.b,
      cq = cb.sr * (M.zoom < 2 ? 1.1 : 0.6),
      used = cb.a > 0.3 ? [[cb.sx - cq, cb.sy - cq - 13, cq * 2, cq * 2 + 26]] : [],
      sc = memScale(),
      at = MEM.map(m => {
        const h = hubOf(m),
          p = memPt(...h)
        return { m, p, y: p[1] - (m.r ? m.r * sc * p[2] + 19 : 13), o: (p[3] || 0) - (m.r ? 0 : 0.1) }
      }).sort((a, b) => b.o - a.o)
    for (const { m, p, y, o } of at)
      if (m.e) {
        const x = p[0] - m.lw / 2,
          hid =
            S.focus !== null ||
            !p[2] ||
            M.in < 0.5 ||
            y < L.y + (M.zoom > 1.4 ? 46 : (parts.hint?.offsetHeight || 0) + 12) ||
            y + 27 > L.y + L.h ||
            p[0] < L.x ||
            p[0] > L.x + L.w ||
            used.some(u => x < u[0] + u[2] + 3 && u[0] < x + m.lw + 3 && y < u[1] + (u[3] || 30) && u[1] < y + 30)
        if (!hid) used.push([x, y, m.lw])
        const tr = `translate(${clamp(x, L.x, L.x + L.w - m.lw).toFixed(1)}px,${y.toFixed(1)}px)`,
          op = hid ? 0 : clamp(0.85 + o * 0.7, 0.45, 1).toFixed(2),
          k = tr + op
        if (m.e._k !== k) {
          m.e._k = k
          m.e.style.pointerEvents = hid ? 'none' : ''
          m.e.style.transform = tr
          m.e.style.opacity = op
        }
      }
    const far = S.focus !== null || M.zoom > 1.4
    if (parts.hint) parts.hint.style.opacity = far ? '0' : '1'
    if ($('#back').hidden === far) {
      $('#back').hidden = !far
      panesDirty = true
    }
  } else if (S.view === 'memory') {
    const used = []
    const pr = m => (S.focus === m.i || M.hov === m.i ? 1e6 : 0) + m.n
    for (const m of [...MEM].sort((a, b) => pr(b) - pr(a)))
      if (m.e) {
        const p = memPt(m.x, m.y, m.h || 0.01),
          bx = [p[0] - m.lw / 2, p[1] - 36, m.lw, 27],
          hit = used.some(u => bx[0] < u[0] + u[2] && u[0] < bx[0] + bx[2] && bx[1] < u[1] + u[3] && u[1] < bx[1] + bx[3]),
          f = !hit && (S.focus === null || S.focus === m.i)
        if (!hit) used.push(bx)
        const tr = `translate(${(p[0] - m.lw / 2).toFixed(1)}px,${(p[1] - 36).toFixed(1)}px)`,
          out = small.matches && (p[1] - 36 < L.y || p[1] - 9 > L.y + L.h),
          op = M.in < 0.5 || hit || out ? 0 : f ? 1 : 0.35,
          k = tr + op + hit
        if (m.e._k !== k) {
          m.e._k = k
          m.e.style.pointerEvents = hit || out ? 'none' : ''
          m.e.style.transform = tr
          m.e.style.opacity = op
        }
      }
    if (parts.hint) {
      const h = small.matches && M.zoom > 1.15 ? '0' : '1'
      if (parts.hint.style.opacity !== h) parts.hint.style.opacity = h
    }
  }
  const tn = $('#tip')._n
  if (tn) tip(tn)
}
const fx = () => {
  const m = MEM[S.focus],
    a = [M.x, M.y],
    p = memPt(m.x, m.y)
  return [p[0] - a[0], p[1] - a[1]]
}

// ---------- go ----------
// ---------- make it yours ----------
// The demo shows this panel: one prompt, three steps. The prompt lives in setup-prompt.txt.
let promptText = ''
function maker(on = true) {
  $('#make').hidden = !on
  $('#hi').hidden = true
  if (on) $('#mkcopy').focus()
}
if (DEMO) {
  document.body.classList.add('demo')
  promptText = await fetch('setup-prompt.txt')
    .then(r => r.text())
    .catch(() => '')
  $('#mkprompt').textContent = promptText.trim()
  $('#mine').hidden = false
  $('#mine').onclick = () => maker()
  $('#mkcopy').onclick = async () => {
    if (await copy(promptText.trim(), 'Copied. Paste it into Claude Code, Codex or any coding agent.')) $('#mkcopy').textContent = 'Copied'
  }
  $('#mkx').onclick = () => maker(false)
  $('#make').onpointerdown = e => {
    if (e.target.id === 'make') maker(false)
  }
  if (!load('hqHi')) {
    $('#hi').hidden = false
    $('#hiyes').onclick = () => maker()
    const bye = () => {
      $('#hi').hidden = true
      save('hqHi', 1)
    }
    $('#hino').onclick = bye
    addEventListener('pointerdown', e => {
      if (!$('#hi').hidden && !$('#hi').contains(e.target)) bye()
    })
  }
}

loadBook()
stamp()
badge()
if (DATA.problems.length) toast(`Your data file has ${plural(DATA.problems.length, 'problem')}.`, true, () => go({ view: 'today' }), 'See it')
new ResizeObserver(() => {
  layout(true)
  ribbon()
}).observe(stage)
addEventListener('resize', fit)
G?.size(W, Hh, scale)
document.fonts.ready.then(() => {
  route()
  requestAnimationFrame(tick)
})
