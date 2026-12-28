// The demo: three made-up companies and a home, written in the same format your own file uses (docs/DATA.md).
// Nothing here is real. Times are worked out from the clock, so it always looks like today.
import { model } from './model.js'
const MIN = 6e4,
  HOUR = 60 * MIN,
  DAY = 24 * HOUR
const random = (...n) => {
  let h = 2166136261
  for (const x of n) {
    h ^= x
    h = Math.imul(h, 16777619)
    h ^= h >>> 13
  }
  h = Math.imul(h ^ (h >>> 16), 2246822507)
  h ^= h >>> 13
  return ((h = Math.imul(h, 3266489909)) ^ (h >>> 16)) >>> 0
}
const chance = (...n) => random(...n) / 4294967296
const at = (now, h, m = 0, days = 0) => {
  const d = new Date(now)
  d.setHours(h, m, 0, 0)
  d.setDate(d.getDate() + days)
  return +d
}

const units = [
  { id: 'kettlewick', name: 'Kettlewick', color: '#4c7dff', about: 'Loose leaf tea, sold online.' },
  { id: 'moss-meeple', name: 'Moss & Meeple', color: '#f2588f', about: 'Small board games.' },
  { id: 'slow-sunday', name: 'Slow Sunday', color: '#d07a1e', about: 'A weekly newsletter.' },
  { id: 'home', name: 'Home', color: '#1fa97a', about: 'Everything that is not work.' },
]
// name, job, shape, pod, hours between runs, what it does, tools
const TEAM = {
  kettlewick: [
    [
      'Window',
      'Shop pages',
      'builds',
      'Shop',
      7,
      'Builds one better version of a shop page at a time and hands it to Taster to test.',
      ['Shop editor'],
    ],
    ['Label', 'Product copy', 'builds', 'Shop', 10, 'Rewrites tea descriptions in plain words, using what buyers say in reviews.', ['Shop editor']],
    ['Taster', 'Page tests', 'judges', 'Shop', 12, 'Runs one page test at a time and calls it when there are enough orders.', ['Test log']],
    ['Ribbon', 'Gift boxes', 'builds', 'Shop', 24, 'Plans the seasonal boxes and their photos.', ['Photo folder']],
    ['Steam', 'Short videos', 'builds', 'Word of mouth', 9, 'Cuts short brewing videos from the kitchen footage.', ['Video editor']],
    ['Whistle', 'Daily posts', 'ships', 'Word of mouth', 8, 'Posts the approved videos and photos.', ['Post queue']],
    ['Sifter', 'Finds tea blogs', 'judges', 'Word of mouth', 24, 'Looks for small blogs and shops that would like a sample.', ['Web search']],
    ['Postcard', 'Weekly email', 'ships', 'Word of mouth', 24, "Drafts Thursday's email and sends it after a yes.", ['Email tool']],
    ['Teaspoon', 'Customer inbox', 'answers', 'Care', 1, 'Answers order questions. Anything about a refund goes to a person.', ['Inbox']],
    ['Refill', 'Subscriptions', 'ships', 'Care', 6, 'Sends the reminder before each refill and handles skips.', ['Shop orders']],
    ['Porch', 'Late parcels', 'watches', 'Care', 2, 'Watches deliveries and tells the customer first when one is late.', ['Shipping']],
    ['Stars', 'Reviews', 'watches', 'Care', 6, 'Reads every review and files what people keep saying.', ['Reviews']],
    ['Pantry', 'Stock levels', 'watches', 'Stock', 2, 'Counts what is left and warns two weeks before a tea runs out.', ['Stock sheet']],
    ['Saucer', 'Supplier orders', 'ships', 'Stock', 24, 'Writes the next supplier order. A person sends it.', ['Stock sheet']],
    ['Kettle', 'Daily numbers', 'watches', 'Stock', 4, 'Adds up orders, refills and refunds every few hours.', ['Shop orders']],
  ],
  'moss-meeple': [
    ['Rulebook', 'Writes the rules', 'builds', 'Workshop', 9, 'Keeps the rules short enough to read at the table.', ['Rules folder']],
    ['Dice', 'Game balance', 'judges', 'Workshop', 8, 'Plays thousands of quick games against itself and flags what wins too often.', ['Simulator']],
    ['Cardstock', 'Print files', 'builds', 'Workshop', 14, 'Makes the print files and checks every edge.', ['Print folder']],
    ['Playtest', 'Reads test notes', 'judges', 'Workshop', 12, 'Turns the notes from game night into a short list of fixes.', ['Notes']],
    ['Drumroll', 'Launch page', 'builds', 'Launch', 10, 'Builds the page for the next game.', ['Site editor']],
    ['Lantern', 'Backer updates', 'ships', 'Launch', 24, 'Writes the update every Friday, good news or bad.', ['Email tool']],
    ['Confetti', 'Trailer cuts', 'builds', 'Launch', 16, 'Cuts the trailer in three lengths.', ['Video editor']],
    ['Compass', 'Finds game shops', 'judges', 'Launch', 24, 'Looks for shops that already sell games like these.', ['Web search']],
    ['Doorbell', 'Backer questions', 'answers', 'Mailroom', 1.5, 'Answers backers within the hour.', ['Inbox']],
    ['Crate', 'Shipping list', 'watches', 'Mailroom', 6, 'Keeps one clean list of who gets what, and where.', ['Shipping']],
    ['Coinpurse', 'Weekly books', 'watches', 'Mailroom', 24, "Sorts the week's costs for a person to check.", ['Books sheet']],
  ],
  'slow-sunday': [
    ['Magpie', 'Finds stories', 'judges', null, 6, 'Brings five stories a day worth writing about.', ['Web search']],
    ['Inkwell', 'First drafts', 'builds', null, 12, 'Writes a rough first draft from the notes.', ['Drafts folder']],
    ['Red Pen', 'Edits', 'judges', null, 12, 'Cuts a third of every draft.', ['Drafts folder']],
    ['Paperboy', 'Sends the issue', 'ships', null, 24, "Sends Sunday's issue at 9, after a yes.", ['Email tool']],
    ['Margin', 'Reader letters', 'answers', null, 3, 'Reads replies and saves the good ones.', ['Inbox']],
  ],
  home: [
    ['Planner', 'Plans the week', 'answers', 'House', 12, 'Fits the week together every Sunday night.', ['Calendar']],
    ['Recipe', 'Dinner list', 'builds', 'House', 24, 'Five dinners and one shopping list.', ['Notes']],
    ['Fuse', 'Bills due', 'watches', 'House', 12, 'Speaks up three days before a bill is due.', ['Bills sheet']],
    ['Attic', 'Backups', 'watches', 'House', 4, 'Copies every folder that matters.', ['Backup drive']],
    ['Suitcase', 'Trips', 'judges', 'House', 24, 'Watches prices for the summer trip.', ['Web search']],
  ],
}
const AI = [
    ['Claude', 'Opus 5.5'],
    ['Codex', ''],
    ['Gemini', ''],
    ['Claude', 'Sonnet 5.5'],
  ],
  PLAIN = ['Attic', 'Kettle', 'Pantry']
const idOf = name => name.toLowerCase().replace(/\W+/g, '-')
const REPORT = {
  Teaspoon:
    '**14 emails answered.** Two were about a late parcel, so Porch has them.\n\nOne person asked for a refund on an opened tin. That one is yours to decide.',
  Taster: '**The brewing guide page is ahead.** 61 orders against 43 for the old page.\n\nCalling it on Thursday, when both have enough orders.',
  Dice: '**The green player wins 58% of games.** It should be close to 50%.\n\nMoving one starting coin fixes it in the simulator. Playtest will try it on Wednesday.',
  Magpie: 'Five stories today. The best one is about a town that turned its phone boxes into tiny libraries.',
}

export function hq(now = Date.now()) {
  const agents = [],
    runs = []
  const add = (a, every, i) => {
    const P = every * HOUR,
      off = chance(i, 77) * P,
      paused = a.status === 'paused'
    for (let k = Math.ceil((now - 7 * DAY - off) / P); k * P + off < now && !paused; k++) {
      const start = Math.round(k * P + off + (chance(i, k, 1) - 0.5) * P * 0.12),
        long = (2.5 + chance(i, k, 2) * 11) * MIN
      if (start > now) continue
      runs.push({ agent: a.id, start, end: start + long > now ? null : Math.round(start + long), ok: start + long > now || chance(i, k, 3) >= 0.011 })
    }
    if (!paused) a.next = Math.round(Math.ceil((now + 5 * MIN - off) / P) * P + off)
    a.schedule = every < 1.2 ? 'Every hour' : every < 24 ? `Every ${every} hours` : 'Every day'
    agents.push(a)
  }
  const brief = `**Kettlewick is on track. Moss & Meeple keeps its new page.**

**Kettlewick:** 118 of 180 new refill customers so far this week. The brewing guide page beat the discount page, so every video links to it now.

**Moss & Meeple:** the pre-order page sold 14 copies in the first 100 visits. We said under 10 would mean a new route, so this one stays.

**Slow Sunday:** the issue is drafted and cut. It goes out on Sunday at 9 if you say yes.

**What we learned:** people who read the brewing guide first order again twice as often. Every Commander has this now.`
  const t8 = at(now, 8, 2) < now ? at(now, 8, 2) : at(now, 8, 2, -1)
  add(
    {
      id: 'chief-of-staff',
      name: 'Chief of Staff',
      role: 'chief',
      job: '',
      about: 'Takes your decisions, passes them on to every Commander and writes the morning brief.',
      ai: 'Claude',
      model: 'Opus 5.5',
      tools: ['Notes', 'Calendar'],
      report: { at: t8, text: brief },
    },
    6,
    1,
  )
  let i = 2
  for (const u of units) {
    const boss = `${u.id}-commander`
    add(
      {
        id: boss,
        name: u.id === 'home' ? 'Home Commander' : `${u.name} Commander`,
        role: 'commander',
        unit: u.id,
        reportsTo: 'chief-of-staff',
        about: `Owns the ${u.name} goals and the route to get there.`,
        ai: 'Claude',
        model: 'Opus 5.5',
        tools: ['Notes'],
      },
      8,
      i++,
    )
    for (const [name, job, shape, pod, every, about, tools] of TEAM[u.id]) {
      const [ai, model] = AI[i % 4],
        a = { id: idOf(name), name, job, shape, unit: u.id, reportsTo: boss, about, tools, ai: PLAIN.includes(name) ? false : ai }
      if (model && a.ai) a.model = model
      if (pod) a.pod = pod
      if (name === 'Suitcase') a.status = 'paused'
      if (REPORT[name]) a.report = { at: now - 2 * HOUR, text: REPORT[name] }
      add(a, every, i++)
    }
  }
  // Three agents are always busy, and they change every twelve minutes.
  for (let b = Math.floor(now / 12 / MIN), k = b - 9; k <= b; k++)
    for (const j of [0, 1, 2]) {
      const a = agents[1 + ((k * 7 + j * 13) % (agents.length - 1))],
        start = k * 12 * MIN + chance(k, j) * 3 * MIN
      if (a.status !== 'paused' && start < now)
        runs.push({ agent: a.id, start: Math.round(start), end: k === b ? null : Math.round(start + (5 + chance(k, j, 2) * 4) * MIN), ok: true })
    }
  // One failure this morning that fixed itself, so you can see what that looks like.
  const oops = runs.filter(r => r.agent === 'porch' && r.end).at(-3)
  if (oops) oops.ok = false

  const d0 = new Date(now),
    year = d0.getFullYear() + (d0.getMonth() > 9 ? 1 : 0),
    M = new Date(now).toLocaleDateString('en-US', { month: 'long' }),
    months = ['Now', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
  const ago7 = new Date(now - 7 * DAY).toLocaleDateString('en-CA')
  const goals = [
    {
      id: 'year-tea',
      level: 'year',
      period: String(year),
      unit: 'kettlewick',
      title: '20,000 refill customers',
      now: 6400,
      target: 20000,
      setBy: 'you',
      route: 'Keep more of the people who already buy. Then grow 11% every month.',
      limit: 'No discounts deeper than 15%',
      newRouteIf: 'Under 7,500 by the end of March',
      steps: months.map((name, k) => ({ name, value: Math.round((6400 * Math.pow(3.125, k / 11)) / 100) * 100, done: k === 0 })),
    },
    {
      id: 'month-tea',
      level: 'month',
      unit: 'kettlewick',
      feeds: 'year-tea',
      title: `700 new refill customers in ${M}`,
      now: 512,
      target: 700,
      route: 'Win the page test, then point everything at the winner.',
      limit: 'No new discounts',
      newRouteIf: 'Under 300 by the 15th',
      team: ['window', 'taster', 'steam', 'refill'],
    },
    {
      id: 'month-games',
      level: 'month',
      unit: 'moss-meeple',
      title: '400 pre-orders for the next game',
      now: 233,
      target: 400,
      route: 'Show the game being played in the first ten seconds of the page.',
      limit: 'No price cuts',
      newRouteIf: 'Under 200 by the 20th',
      team: ['drumroll', 'confetti', 'compass'],
    },
    {
      id: 'month-news',
      level: 'month',
      unit: 'slow-sunday',
      title: '1,200 new readers',
      now: 730,
      target: 1200,
      route: 'Ask readers to forward one story they liked.',
      limit: 'One email a week, never more',
      newRouteIf: 'Under 500 by the 15th',
      team: ['magpie', 'inkwell', 'paperboy'],
    },
    {
      id: 'week-tea',
      level: 'week',
      unit: 'kettlewick',
      feeds: 'month-tea',
      title: '180 new refill customers this week',
      now: 118,
      target: 180,
      route: 'Link every video to the brewing guide page. It beat the discount page by 18 orders last week.',
      limit: 'No new discounts. Refunds stay under 4%.',
      newRouteIf: 'Under 90 by Wednesday night. Then the old page comes back and we try sample tins.',
      team: ['window', 'steam', 'whistle', 'taster', 'refill'],
    },
    {
      id: 'week-games',
      level: 'week',
      unit: 'moss-meeple',
      feeds: 'month-games',
      title: 'Sell 60 pre-orders',
      now: 41,
      target: 60,
      route: 'Put the two-minute play video at the top of the page.',
      limit: 'No price cuts',
      newRouteIf: 'Under 10 orders in the first 100 visits. Then we lead with the art.',
      team: ['drumroll', 'confetti', 'lantern'],
    },
    {
      id: 'week-news',
      level: 'week',
      unit: 'slow-sunday',
      feeds: 'month-news',
      title: 'Book 3 guest writers',
      now: 2,
      target: 3,
      measure: 'writers',
      route: 'Ask past guests who they would want to read.',
      limit: 'You approve every invite',
      newRouteIf: 'No yes by Thursday',
      team: ['magpie', 'margin'],
    },
    {
      id: 'last-week-tea',
      level: 'week',
      period: ago7,
      unit: 'kettlewick',
      feeds: 'month-tea',
      title: '150 new refill customers',
      now: 161,
      target: 150,
      route: 'Test the brewing guide page against the discount page.',
      team: ['window', 'taster'],
    },
    {
      id: 'last-week-games',
      level: 'week',
      period: ago7,
      unit: 'moss-meeple',
      feeds: 'month-games',
      title: 'Fill the next game night',
      now: 12,
      target: 12,
      measure: 'seats',
      route: 'Ask last month\'s players to bring one friend.',
      team: ['playtest', 'lantern'],
    },
    {
      id: 'pod-shop',
      level: 'week',
      unit: 'kettlewick',
      pod: 'Shop',
      owner: 'window',
      feeds: 'week-tea',
      title: '5 orders from every 100 visits',
      now: 4.1,
      start: 3,
      target: 5,
      team: ['label', 'taster', 'ribbon'],
    },
    {
      id: 'pod-launch',
      level: 'week',
      unit: 'moss-meeple',
      pod: 'Launch',
      owner: 'drumroll',
      feeds: 'week-games',
      title: '900 visits to the pre-order page',
      now: 610,
      target: 900,
      team: ['lantern', 'confetti', 'compass'],
    },
  ]
  const week = new Date(now)
  week.setDate(week.getDate() - 7)
  return {
    name: 'Agent HQ',
    you: 'Sam',
    units,
    agents,
    runs,
    goals,
    vision: {
      title: 'Make small things people keep.',
      text: ['A few tiny companies, run by one person and a lot of agents.'],
      beliefs: [
        ['Say it early', 'Bad news on Monday is cheaper than bad news on Friday.'],
        ['Finish first', 'One thing done beats three things started.'],
        ['Real numbers', 'If nobody counted it, it did not happen.'],
        ['Write it down', 'Every lesson goes where the next agent will read it.'],
      ],
      steps: [
        ['Look', 'Read what is already there.'],
        ['Cut', 'Drop what nobody would miss.'],
        ['Try small', 'One page, one email, one table.'],
        ['Check', 'Count it before you call it.'],
        ['Repeat', 'Only then put it on a schedule.'],
      ],
      line: 'Ask a person before you send, spend or delete.',
    },
    journal: [
      [-30, 'kettlewick', 'The brewing guide page won. Every video links to it now.', 'week-tea'],
      [-27, 'moss-meeple', 'Moved one starting coin. Green wins half its games again.'],
      [-25, 'slow-sunday', 'Two past guests said yes. One more to go.', 'week-news'],
      [-6, 'kettlewick', 'Two weeks of jasmine left. The supplier order is written and waiting for you.'],
      [-4, 'moss-meeple', 'The play video is at the top of the page. 41 pre-orders so far.', 'week-games'],
      [-2.5, 'home', 'Dinner list is done. The dentist moved to Tuesday.'],
    ].map(([h, unit, text, goal]) => ({ at: now + h * HOUR, unit, text, ...(goal && { goal }) })),
    reviews: [
      {
        level: 'week',
        period: week.toLocaleDateString('en-CA'),
        unit: 'kettlewick',
        well: ['The guide page beat the discount page.', 'Refill reminders cut skips by a third.'],
        bad: ['Two teas ran out over the weekend.'],
        learned: ['People buy the tea they just learned to brew.'],
        next: ['Warn about stock two weeks ahead, not one.'],
      },
      {
        level: 'week',
        period: week.toLocaleDateString('en-CA'),
        unit: 'moss-meeple',
        well: ['Game night filled up in a day.'],
        bad: ['The first trailer was too slow.'],
        learned: ['Show hands and dice before the logo.'],
        next: ['Cut the trailer to 20 seconds.'],
      },
    ],
    memory: areas(now).map(({ name, group, unit, notes, updated }) => ({ name, group, unit, notes, updated })),
    machines: [
      {
        name: 'Laptop',
        kind: 'laptop',
        about: 'Most agents start here, on a schedule.',
        jobs: [
          ['attic', 'Backups'],
          ['kettle', 'Daily numbers'],
          ['pantry', 'Stock count'],
          ['teaspoon', 'Customer inbox'],
          ['doorbell', 'Backer questions'],
          ['magpie', 'Story finder'],
          ['porch', 'Late parcels'],
          ['chief-of-staff', 'Morning brief'],
          ['dice', 'Game simulator'],
          ['fuse', 'Bills'],
        ].map(([agent, name]) => ({ agent, name, ok: true, running: runs.some(r => r.agent === agent && r.end === null) })),
      },
      { name: 'Mini in the closet', kind: 'mini', about: 'Always on. Runs the long jobs at night.', ok: true, status: 'Online' },
      { name: 'Old phone', kind: 'phone', about: 'Agents borrow it to check pages on a small screen.', ok: true, status: 'Online' },
      { name: 'Rented server', kind: 'server', about: "Hosts the shop. It doesn't report here yet." },
    ],
    ai: [
      ['Claude', 64, 3.2],
      ['Codex', 88, 5.1],
      ['Gemini', 41, 2.4],
      ['Grok', 9, 1.3],
    ].map(([name, left, days]) => ({
      name,
      left,
      at: now,
      resets: Math.ceil((now + days * DAY) / HOUR) * HOUR,
      history: Array.from({ length: 337 }, (_, k) => {
        const back = ((336 - k) * HOUR) / 2,
          since = (7 - days) * DAY
        return [
          now - back,
          back > since
            ? Math.max(4, 58 - ((since + 4 * DAY - back) / DAY) * 9)
            : Math.round((100 - (100 - left) * Math.pow(1 - back / since, 1.15)) * 10) / 10,
        ]
      }),
    })),
    asks: [
      { agent: 'ribbon', title: 'Ribbon has a question', text: 'Which photo goes on the winter box, the kettle or the window?', at: now - HOUR },
    ],
  }
}

// ---------- made-up notes ----------
const SUBJECT = {
  diary: [
    'Walk by the canal',
    'Idea for a slower shop',
    'What the best cafes do',
    'Notes on patience',
    'A better morning',
    'Book list',
    'Things I got wrong',
    'On finishing',
    'Ten small bets',
    'Lunch with an old friend',
    'Why people come back',
    'Packing light',
  ],
  daily: ['Daily log'],
  kettlewick: ['Brewing guide', 'Jasmine supplier', 'Refill reminder', 'Winter box', 'Page test', 'Customer words', 'Kitchen shoot', 'Tin sizes'],
  'moss-meeple': ['Starting coins', 'Game night', 'Rules draft', 'Box art', 'Trailer cut', 'Print check', 'Shop list'],
  'slow-sunday': ['Issue draft', 'Story idea', 'Reader letter', 'Guest writer', 'Subject lines'],
  home: ['Dinner list', 'Summer trip', 'Bills', 'Garden', 'Backup check'],
  skills: ['How to write a brief', 'How to call a test', 'How to answer a refund', 'How to cut a video', 'How to log a run'],
}
const AREAS = [
  ['Notebook', 'Your notes', null, 2860, 'diary'],
  ['Daily log', 'What agents know', null, 329, 'daily'],
  ['Kettlewick', 'What agents know', 'kettlewick', 412, 'kettlewick'],
  ['Moss & Meeple', 'What agents know', 'moss-meeple', 268, 'moss-meeple'],
  ['Slow Sunday', 'What agents know', 'slow-sunday', 174, 'slow-sunday'],
  ['Home', 'What agents know', 'home', 96, 'home'],
  ['Skills', 'What agents know', null, 58, 'skills'],
]
const areas = now =>
  AREAS.map(([name, group, unit, notes, key], i) => ({
    name,
    group,
    unit: unit || undefined,
    notes,
    key,
    updated: Math.round(now - chance(i, 5) * 9 * HOUR),
  }))
let NOTES = null
function notes() {
  if (NOTES) return NOTES
  const now = Date.now(),
    list = []
  areas(now).forEach((a, i) => {
    for (let k = 0; k < a.notes; k++) {
      const t = a.updated - k * (a.key === 'daily' ? DAY : (6 + chance(i, 9) * 9) * HOUR) - (k ? chance(i, k) * 5 * HOUR : 0),
        s = SUBJECT[a.key],
        d = new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
      list.push({ id: `n${i}-${k}`, title: `${s[k % s.length]}, ${d}`, t: Math.round(t), a: i, k, key: a.key })
    }
  })
  return (NOTES = {
    list,
    by: new Map(list.map(n => [n.id, n])),
    areas: areas(now).map(a => ({ name: a.name, source: a.group, lane: a.unit || 'Top', n: a.notes, t: a.updated })),
  })
}
const LINES = [
  'The short version: do less of it, and do it better.',
  'Tried it twice. The second time was easier because the first one was written down.',
  'Ask one more person before deciding.',
  'It took half as long as planned.',
  'Nobody noticed the thing we worried about.',
  'Worth trying again in the spring.',
  'Next time, start with the smallest version.',
  'Kept the part people mentioned without being asked.',
]
function note(id) {
  const { list, by, areas } = notes(),
    n = by.get(id)
  if (!n) throw Error('That note is gone')
  const near = [1, 3, 8].map(d => by.get(`n${n.a}-${n.k + d}`)).filter(Boolean),
    from = [2, 5].map(d => by.get(`n${n.a}-${n.k - d}`)).filter(Boolean),
    say = q => LINES[(random(n.a, n.k) + q * 3) % LINES.length]
  return {
    id,
    title: n.title,
    t: n.t,
    area: areas[n.a].name,
    folder: '',
    file: '',
    to: Object.fromEntries(near.map(x => [x.title.toLowerCase(), x.id])),
    links: near.map(x => x.id),
    from: from.map(x => x.id),
    more: false,
    text: `${say(1)}\n\n- ${say(2)}\n- ${say(3)}\n\n${near[0] ? `See also [[${near[0].title}]].` : ''}\n\nThis is a made-up note.`,
  }
}
function find(q) {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean),
    hits = notes().list.filter(n => words.every(w => n.title.toLowerCase().includes(w)))
  return { total: hits.length, hits: hits.slice(0, 1500).map(n => [n.id]) }
}

// Answers the same questions the local server does.
export async function api(path) {
  const [name, query] = path.split('?'),
    q = new URLSearchParams(query)
  if (name === 'state') return model(hq()).state
  if (name === 'goals') return model(hq()).goals
  if (name === 'notes') {
    const { list, areas } = notes()
    return { areas, notes: list.map(n => [n.id, n.title, n.t, n.a]) }
  }
  if (name === 'note') return note(q.get('id'))
  if (name === 'find') return find(q.get('q') || '')
}
