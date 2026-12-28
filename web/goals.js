// The Goals page. Everything on it comes from "goals", "vision", "journal" and "reviews" in your data file.
// Buttons never edit the file. They write the change as a prompt and copy it, so your agent makes it.
export const LEVELS = ['week', 'month', 'year', 'vision']
const UP = '<svg viewBox="0 0 24 24"><path d="m6 14.5 6-6 6 6"/></svg>',
  DOWN = '<svg viewBox="0 0 24 24"><path d="m6 9.5 6 6 6-6"/></svg>',
  LEFT = '<svg viewBox="0 0 24 24"><path d="m14.5 6-6 6 6 6"/></svg>',
  RIGHT = '<svg viewBox="0 0 24 24"><path d="m9.5 6 6 6-6 6"/></svg>'
const at = {},
  more = new Set(),
  U = { open: null, lane: null, edit: false } // the period on show, the panel that is open, the review tab
export const busy = () => !!U.open || U.edit
const D = p => new Date(p + (p.length === 4 ? '-01-01' : p.length === 7 ? '-01' : '') + 'T12:00'),
  md = d => d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
const add = (d, n) => {
  const x = new Date(d)
  x.setDate(x.getDate() + n)
  return x
}
const pname = (l, p, now) =>
  l === 'year' ? p : l === 'month' ? D(p).toLocaleDateString('en-US', { month: 'long' }) : p === now.week ? 'This week' : `Week of ${md(D(p))}`
const span = (l, p) => {
  if (l === 'year') return 'Jan 1 to Dec 31'
  if (l === 'week') return `${md(D(p))} to ${md(add(D(p), 6))}`
  const d = D(p),
    e = new Date(d.getFullYear(), d.getMonth() + 1, 0)
  return `${md(d)} to ${e.getDate()}`
}
const short = (v, u) => {
  if (v === null || v === undefined) return 'Not counted yet'
  if (u !== '$') return v.toLocaleString('en-US') + (u === '%' ? '%' : u ? ' ' + (v === 1 ? u.replace(/s$/, '') : u) : '')
  const a = Math.abs(v),
    s = v < 0 ? '-$' : '$'
  return (
    s +
    (a >= 1e6
      ? (Math.round(a / 1e4) / 100).toLocaleString('en-US') + 'M'
      : a >= 1e4
        ? (Math.round(a / 100) / 10).toLocaleString('en-US') + 'k'
        : a % 1
          ? a.toFixed(2)
          : a.toLocaleString('en-US'))
  )
}
// How full the bar is. A goal that starts above its target counts down.
const prog = g => {
  const n = g.now ?? 0,
    t = g.target
  if (t === null || t === undefined) return 0
  const s = g.start ?? 0
  return Math.round(Math.min(1, Math.max(0, t === s ? 1 : (n - s) / (t - s))) * 100)
}
// How wide each card is, so a row never ends half empty.
const wide = n => {
  const o = []
  let k = n
  while (k > 0) {
    const r = k <= 4 ? k : k === 5 || k === 6 ? 3 : 4
    for (let i = 0; i < r; i++) o.push(12 / r)
    k -= r
  }
  return o
}
const FILE = 'Update my-hq/hq.json using docs/DATA.md, run "node hq.mjs check", and tell the agents it affects.'

export function goals(el, level, h) {
  const { B, BY, CSS, NAME, LANES, chief, esc, small, pick, copy, tip, go, touched, fmt, prompts } = h,
    again = () => goals(el, level, h)
  if (!B) {
    el.innerHTML = ''
    return touched()
  }
  const V = B.vision,
    i = LEVELS.indexOf(level),
    now = B.now,
    order = l => (LANES.indexOf(l) < 0 ? 99 : LANES.indexOf(l)),
    cmp = (a, b) => order(a.lane) - order(b.lane)
  const periods = l => [...new Set([...B.goals.filter(g => g.level === l), ...B.reviews.filter(r => r.level === l)].map(x => x.period))].sort()
  const cur = l =>
    at[l] && periods(l).includes(at[l]) ? at[l] : periods(l).find(p => p >= now[l] && B.goals.some(g => g.level === l && g.period === p)) || now[l]
  const here = l => B.goals.filter(g => g.level === l && g.period === cur(l) && !g.pod).sort(cmp),
    P = level === 'vision' ? null : cur(level),
    top = B.goals.find(g => g.level === 'year')
  const agent = id => BY.get(id)?.name || id,
    full = id => agent(id) + (BY.get(id)?.job ? ', ' + BY.get(id).job : ''),
    orb = (id, t) =>
      `<button data-a="${id}" ${t ? `data-tip="${esc(full(id))}"` : ''} aria-label="${esc(full(id))}"><i class="av" data-orb="${id}"></i></button>`
  const day = t => (new Date(t).toDateString() === new Date().toDateString() ? fmt(t) : md(new Date(t)))
  const hop = (l, svg) => {
    if (!l) return ''
    const k = l === 'vision' ? 0 : here(l).length,
      n = l === 'vision' ? V?.title || 'Not written yet' : l === 'year' && k === 1 ? here(l)[0].title : `${k} goal${k === 1 ? '' : 's'}`
    return `<button class="ghop" data-l="${l}">${svg}<small>${l === 'vision' ? 'Vision' : pname(l, cur(l), now)}</small><b>${esc(n)}</b></button>`
  }

  // ---------- one goal ----------
  const panel = g => {
    const o = agent(g.owner),
      k = U.open?.id === g.id && U.open.k,
      buttons = yes =>
        `<div class="acts"><button class="gh sm pri">${yes}</button><button type="button" class="gh sm" data-x>Cancel</button></div></form>`
    if (k === 'route')
      return `<form class="gpan" data-f="route"><b>Ask ${esc(o)} for a new route</b><p>The goal and the number stay.</p><textarea rows="2" maxlength="500" placeholder="Anything it should know? Optional" aria-label="Anything it should know"></textarea>${buttons('Copy the request')}`
    if (k === 'change')
      return `<form class="gpan" data-f="change"><b>Change this goal</b><label>Goal<input name="title" maxlength="90" value="${esc(g.title)}"></label><label>Target${g.measure ? ` (${esc(g.measure)})` : ''}<input name="target" inputmode="decimal" value="${g.target ?? ''}"></label><label>Limit<input name="limit" maxlength="140" value="${esc(g.limit)}"></label>${buttons('Copy the change')}`
    return `<div class="acts">${g.status === 'on' ? '<button class="gh sm" data-k="route">New route</button><button class="gh sm" data-k="change">Change</button><button class="gh sm" data-k="stop">Stop</button>' : '<button class="gh sm" data-k="resume">Turn back on</button>'}</div>`
  }
  const card = (g, k, l) => {
    const big = more.has(g.id),
      j = B.journal.filter(e => e.goal === g.id).at(-1),
      t = g.team.filter(id => BY.has(id)),
      extra = g.newRouteIf || g.limit
    return `<section class="card glass gc${g.status === 'on' ? '' : ' off'}${big ? ' all' : ''}" style="--sp:${Math.min(6, wide(l.length)[k])}" data-g="${g.id}"><button class="gown" data-a="${g.owner}"><i class="av" data-orb="${g.owner}"></i><span><b>${esc(agent(g.owner))}</b><small>${esc(g.pod || (g.setBy ? 'Set by ' + g.setBy : 'Owns this goal') + (g.setAt ? ', ' + day(g.setAt) : ''))}</small></span></button><h3>${esc(g.title)}</h3><div><div class="gbar"><i style="--w:${prog(g)}%;--c:${CSS[g.lane]}"></i></div><div class="gnum"><span>${esc(short(g.now, g.measure))}</span><span>${g.target === null ? 'No target' : esc(short(g.target, g.measure))}</span></div></div>${g.status === 'on' ? '' : '<p class="gst">Stopped. Nothing new starts for it.</p>'}${
      U.open?.id === g.id
        ? ''
        : `${g.route ? `<div class="gj"><small>The route</small><p class="gr">${esc(g.route)}</p></div>` : ''}${j ? `<p class="gj"><small>Journal, ${day(j.t)}</small>${esc(j.text)}</p>` : ''}${big ? `${g.newRouteIf ? `<div class="gj"><small>New route if</small>${esc(g.newRouteIf)}</div>` : ''}${g.limit ? `<div class="gj"><small>Limit</small>${esc(g.limit)}</div>` : ''}` : ''}${extra ? `<button class="gmore" data-m="${g.id}" aria-expanded="${big}">${big ? 'Show less' : 'Limit and full route'}</button>` : ''}${
            t.length
              ? `<div class="gteam"><small>${t.length === 1 ? '1 agent' : t.length + ' agents'}</small><span>${t
                  .slice(0, 5)
                  .map(id => orb(id, 1))
                  .join('')}${t.length > 5 ? `<em data-tip="${esc(t.slice(5).map(agent).join(', '))}">+${t.length - 5}</em>` : ''}</span></div>`
              : '<div class="gteam"></div>'
          }`
    }${panel(g)}</section>`
  }
  const none = l =>
    P < now[l]
      ? '<section class="card glass empty"><h2>No goals were set for this one</h2></section>'
      : `<section class="card glass empty"><h2>No goals for ${l === 'week' ? 'this week' : l === 'month' ? 'this month' : 'this year'} yet</h2><p class="muted">A goal is four things: the number, the route to get there, a limit it can't cross, and when to try a new route.</p><div class="acts"><button class="gh" data-copy="goals">Copy a prompt that writes them with you</button></div></section>`

  // ---------- journal and reviews ----------
  const review = (l, p, cls) => {
    const ps = periods(l).filter(x => x <= p && B.reviews.some(r => r.level === l && r.period === x)),
      q = ps.at(-1),
      rs = q ? B.reviews.filter(r => r.level === l && r.period === q).sort(cmp) : [],
      r = rs.find(r => r.lane === U.lane) || rs[0]
    const box = (t, a) => (a.length ? `<div><h3 class="s">${t}</h3><ul class="gul">${a.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>` : '')
    return `<section class="card glass ${cls}"><h2>${q ? `${pname(l, q, now)}, looking back` : 'Looking back'} <small>What worked and what didn't</small></h2>${r ? `<div class="gtab">${rs.map(x => `<button data-rl="${x.lane}" aria-pressed="${x === r}">${esc(NAME[x.lane])}</button>`).join('')}</div><div class="gref">${box('What went well', r.well)}${box("What didn't", r.bad)}${box('What we learned', r.learned)}${box("What's next", r.next)}</div>` : '<p class="muted" style="margin-top:10px">Nothing written yet.</p>'}</section>`
  }
  const diary = () => {
    const a = +D(P) - 12 * 36e5,
      js = B.journal.filter(e => e.t >= a && e.t < a + 7 * 864e5).reverse(),
      days = [...new Set(js.map(e => new Date(e.t).toDateString()))]
    return `<section class="card glass c5"><h2>Daily journal <small>What each Commander did</small></h2>${
      days.length
        ? days
            .map(
              d =>
                `<h3 class="s gday">${d === new Date().toDateString() ? 'Today' : new Date(d).toLocaleDateString('en-US', { weekday: 'long' })}</h3><div class="gdo">${js
                  .filter(e => new Date(e.t).toDateString() === d)
                  .map(e => `<div>${orb(e.agent, 1)}<span>${esc(e.text)}</span></div>`)
                  .join('')}</div>`,
            )
            .join('')
        : '<p class="muted" style="margin-top:10px">Nothing written yet this week.</p>'
    }</section>`
  }
  // Pod goals, and the bigger goal each one adds up to.
  const pods = () => {
    const ps = B.goals.filter(g => g.pod && g.level === level && g.period === P).sort(cmp)
    if (!ps.length) return ''
    return `<section class="card glass c12"><h2>Who's working on it <small>Each pod shares one number that feeds a bigger goal</small></h2><div class="gpods">${ps
      .map(p => {
        const up = B.goals.find(g => g.id === p.feeds)
        return `<div style="--c:${CSS[p.lane]}"><div class="gpn"><b>${esc(p.pod)}</b><small>${esc(NAME[p.lane])}${up ? ', feeds ' + esc(up.title) : ''}</small></div><div class="gpg"><span>${esc(p.title)}</span><div class="gbar"><i style="--w:${prog(p)}%;--c:${CSS[p.lane]}"></i></div><small><b>${esc(short(p.now, p.measure))}</b><em>${esc(short(p.target, p.measure))}</em></small></div><div class="gteam"><span>${[p.owner, ...p.team.filter(i => i !== p.owner)].map(id => orb(id, 1)).join('')}</span><small>${esc(agent(p.owner))} leads</small></div></div>`
      })
      .join('')}</div></section>`
  }
  const steps = g => {
    const m = Math.max(...g.steps.map(s => +s.value))
    return `<section class="card glass gstep"><h2>The steps to ${esc(g.title)}</h2><div class="gsteps" style="grid-template-columns:repeat(${g.steps.length},1fr)">${g.steps.map((s, k) => `<div class="${k % 3 === 0 || k === g.steps.length - 1 ? 'k' : ''}${s.done ? ' n' : ''}" style="--c:${CSS[g.lane]}" data-tip="${esc(s.name)}: ${esc(short(+s.value, g.measure))}"><b>${esc(short(+s.value, g.measure === '$' ? '$' : ''))}</b><i style="--h:${((s.value / m) * 116).toFixed(0)}px"></i><span>${esc(s.name)}</span></div>`).join('')}</div></section>`
  }

  const vision = () =>
    U.edit
      ? `<section class="card glass c12"><form class="gpan gved" data-f="vision"><label>Where you're going<input name="title" maxlength="90" value="${esc(V?.title)}"></label><label>In a few lines<textarea name="text" rows="3">${esc(V?.text.join('\n'))}</textarea></label><label>What you believe, one per line, strongest first<textarea name="beliefs" rows="6">${esc(V?.beliefs.map(b => b.filter(Boolean).join('. ')).join('\n'))}</textarea></label><label>How you work, in order, one per line<textarea name="steps" rows="5">${esc(V?.steps.map(b => b.filter(Boolean).join('. ')).join('\n'))}</textarea></label><div class="acts"><button class="gh sm pri">Copy the change</button><button type="button" class="gh sm" data-x>Cancel</button></div></form></section>`
      : !V
        ? '<section class="card glass empty"><h2>No vision yet</h2><p class="muted">One line on where you\'re going and the few values every agent should follow. Press Edit to write it.</p></section>'
        : `${V.beliefs.length ? `<section class="card glass c12"><h2>What we believe</h2><ol class="gval" style="grid-template-rows:repeat(${Math.ceil(V.beliefs.length / 2)},auto)">${V.beliefs.map(([a, b]) => `<li><b>${esc(a)}</b><span>${esc(b)}</span></li>`).join('')}</ol></section>` : ''}${V.steps.length ? `<section class="card glass c12"><h2>How we work <small>Always in this order</small></h2><ol class="gsix">${V.steps.map(([a, b]) => `<li><b>${esc(a)}</b><span>${esc(b)}</span></li>`).join('')}</ol>${V.line ? `<p class="gline">${esc(V.line)}</p>` : ''}</section>` : ''}`

  const ps = level === 'vision' ? [] : periods(level),
    pi = ps.indexOf(P),
    gs = P ? here(level) : []
  const head =
    level === 'vision'
      ? [V?.title || 'Where are you going?', '']
      : level === 'year' && gs.length === 1
        ? [gs[0].title, gs[0].route]
        : [pname(level, P, now), `${span(level, P)}.${gs.length ? ' Each goal adds up to the one above it.' : ''}`]
  const team = level === 'vision' ? '' : pods(),
    cards = gs.length ? gs.map(card).join('') : team ? '' : none(level)
  const main = {
    week: () => cards + team + diary() + review('week', P, 'c7'),
    month: () => cards + team + review('month', P, 'c12'),
    year: () =>
      gs
        .filter(g => g.steps.length)
        .map(steps)
        .join('') +
      cards +
      team +
      review('year', P, 'c12'),
    vision,
  }[level]()
  const keep = el.scrollTop
  el.innerHTML = `<div class="bento${U.open ? ' op' : ''}"><section class="card glass ghero"><i class="av" data-orb="${chief.id}" data-big></i><div class="tx">${hop(LEVELS[i + 1], UP)}<div class="gh1"><h1>${esc(head[0])}</h1>${ps.length > 1 ? `<span class="gstp"><button data-p="${ps[pi - 1] || ''}" ${pi > 0 ? '' : 'disabled'} aria-label="Earlier">${LEFT}</button><button data-p="${ps[pi + 1] || ''}" ${pi < ps.length - 1 ? '' : 'disabled'} aria-label="Later">${RIGHT}</button></span>` : ''}</div>${head[1] ? `<p>${esc(head[1])}</p>` : ''}${level === 'vision' ? (V?.text || []).map(t => `<p>${esc(t)}</p>`).join('') : ''}${hop(LEVELS[i - 1], DOWN)}</div>${level === 'vision' && !U.edit ? '<button class="gh gedit" id="gedit">Edit</button>' : ''}</section>${main}</div>`
  el.scrollTop = keep

  // ---------- what the buttons do ----------
  const all = (s, f) => el.querySelectorAll(s).forEach(f),
    done = async text => {
      if (await copy(text)) {
        U.open = null
        U.edit = false
        again()
      }
    }
  all(
    '[data-l]',
    b =>
      (b.onclick = () => {
        U.open = null
        U.edit = false
        go(b.dataset.l)
        el.scrollTop = 0
      }),
  )
  all(
    '[data-p]',
    b =>
      (b.onclick = () => {
        at[level] = b.dataset.p
        U.open = null
        again()
      }),
  )
  all(
    '[data-rl]',
    b =>
      (b.onclick = () => {
        U.lane = b.dataset.rl
        again()
      }),
  )
  all('[data-a]', b => (b.onclick = () => BY.get(b.dataset.a) && pick(BY.get(b.dataset.a))))
  all('[data-copy]', b => (b.onclick = () => copy(prompts[b.dataset.copy])))
  all('[data-tip]', b => {
    b.onpointerenter = b.onfocus = e => {
      if (e.pointerType === 'touch') return
      const r = b.getBoundingClientRect()
      tip(esc(b.dataset.tip), r.left + r.width / 2, r.top - 6)
    }
    b.onpointerleave = b.onblur = () => tip()
  })
  all(
    '.gc [data-k]',
    b =>
      (b.onclick = () => {
        const id = b.closest('[data-g]').dataset.g,
          k = b.dataset.k,
          g = B.goals.find(g => g.id === id)
        if (k === 'stop')
          return done(
            `Stop the goal "${g.title}" (id ${g.id}). Its agents start nothing new for it. Leave what is already live alone. Set its "status" to "stopped". ${FILE}`,
          )
        if (k === 'resume') return done(`Turn the goal "${g.title}" (id ${g.id}) back on. Remove its "status". ${FILE}`)
        U.open = { id, k }
        again()
        el.querySelector('.gpan textarea,.gpan input')?.focus({ preventScroll: true })
      }),
  )
  all(
    '[data-m]',
    b =>
      (b.onclick = () => {
        const id = b.dataset.m
        more.has(id) ? more.delete(id) : more.add(id)
        again()
      }),
  )
  all(
    '[data-x]',
    b =>
      (b.onclick = () => {
        U.open = null
        U.edit = false
        again()
      }),
  )
  all(
    '.gpan textarea,.gpan input',
    m =>
      (m.onkeydown = e => {
        e.stopPropagation()
        if (e.key === 'Escape') {
          U.open = null
          U.edit = false
          again()
        }
      }),
  )
  all(
    '.gpan',
    f =>
      (f.onsubmit = e => {
        e.preventDefault()
        const g = B.goals.find(g => g.id === f.closest('[data-g]')?.dataset.g),
          v = n => f.elements[n].value.trim()
        if (f.dataset.f === 'route') {
          const t = f.querySelector('textarea').value.trim()
          return done(
            `Message for ${agent(g.owner)}: find a new route for the goal "${g.title}" (id ${g.id}). The number stays the same.${g.route ? ` The route now: ${g.route}` : ''}${t ? ` Keep in mind: ${t}` : ''}\nWrite the new "route" and "newRouteIf". ${FILE}`,
          )
        }
        if (f.dataset.f === 'change')
          return done(
            `Change the goal "${g.title}" (id ${g.id}):\n- title: ${v('title')}\n- target: ${v('target')}\n- limit: ${v('limit') || 'none'}\n${FILE}`,
          )
        done(
          `Change the "vision" in my HQ to this:\n- title: ${v('title')}\n- text:\n${v('text')}\n- beliefs, strongest first:\n${v('beliefs')}\n- steps, in order:\n${v('steps')}\n${FILE}`,
        )
      }),
  )
  const ed = el.querySelector('#gedit')
  if (ed)
    ed.onclick = () => {
      U.edit = true
      again()
    }
  touched()
}
