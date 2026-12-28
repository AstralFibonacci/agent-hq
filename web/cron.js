// Reads the five parts of a cron schedule ("0 7 * * 1-5"): when it runs next, and how to say it in words.
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const NAMES = {
  sun: 0,
  mon: 1,
  tue: 2,
  wed: 3,
  thu: 4,
  fri: 5,
  sat: 6,
  jan: 1,
  feb: 2,
  mar: 3,
  apr: 4,
  may: 5,
  jun: 6,
  jul: 7,
  aug: 8,
  sep: 9,
  oct: 10,
  nov: 11,
  dec: 12,
}
const SHORT = {
  '@hourly': '0 * * * *',
  '@daily': '0 0 * * *',
  '@midnight': '0 0 * * *',
  '@weekly': '0 0 * * 0',
  '@monthly': '0 0 1 * *',
  '@yearly': '0 0 1 1 *',
  '@annually': '0 0 1 1 *',
}
const RANGES = [
  [0, 59],
  [0, 23],
  [1, 31],
  [1, 12],
  [0, 7],
]

function part(text, [low, high]) {
  const out = new Set()
  for (const piece of text.toLowerCase().split(',')) {
    const m = piece.match(/^(\*|[a-z]{3}|\d+)(?:-([a-z]{3}|\d+))?(?:\/(\d+))?$/)
    if (!m) return null
    const number = v => (v in NAMES ? NAMES[v] : +v)
    const from = m[1] === '*' ? low : number(m[1])
    const to = m[1] === '*' ? high : m[2] ? number(m[2]) : m[3] ? high : from
    const step = +(m[3] || 1)
    if (!(from >= low && to <= high && from <= to && step > 0)) return null
    for (let v = from; v <= to; v += step) out.add(v)
  }
  return out
}

export function parseCron(text) {
  const words = (SHORT[String(text).trim()] || String(text).trim()).split(/\s+/)
  if (words.length !== 5) return null
  const sets = words.map((w, i) => part(w, RANGES[i]))
  if (sets.includes(null)) return null
  if (sets[4].has(7)) sets[4].add(0)
  return { words, minute: sets[0], hour: sets[1], date: sets[2], month: sets[3], weekday: sets[4] }
}

export function nextCron(text, after) {
  const c = parseCron(text)
  if (!c) return null
  const t = new Date(after)
  t.setSeconds(0, 0)
  t.setMinutes(t.getMinutes() + 1)
  const anyDate = c.words[2] === '*',
    anyWeekday = c.words[4] === '*'
  for (let i = 0; i < 20000; i++) {
    const date = c.date.has(t.getDate()),
      weekday = c.weekday.has(t.getDay())
    const day = anyDate || anyWeekday ? date && weekday : date || weekday
    if (!c.month.has(t.getMonth() + 1) || !day) {
      t.setDate(t.getDate() + 1)
      t.setHours(0, 0, 0, 0)
      continue
    }
    if (!c.hour.has(t.getHours())) {
      t.setHours(t.getHours() + 1, 0, 0, 0)
      continue
    }
    if (!c.minute.has(t.getMinutes())) {
      t.setMinutes(t.getMinutes() + 1)
      continue
    }
    return +t
  }
  return null
}

export function sayCron(text) {
  const c = parseCron(text)
  if (!c) return null
  const [minute, hour, date, month, weekday] = c.words
  const clock = (h, m) => `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`
  const days =
    month !== '*' || date !== '*'
      ? null
      : weekday === '*'
        ? 'Every day'
        : [1, 2, 3, 4, 5].every(d => c.weekday.has(d)) && !c.weekday.has(0) && !c.weekday.has(6)
          ? 'Weekdays'
          : [...c.weekday]
              .filter(d => d < 7)
              .map(d => DAYS[d])
              .join(', ')
  if (!days) return `On a schedule (${text})`
  const tail = days === 'Every day' ? '' : ', ' + days
  if (minute === '*' && hour === '*') return 'Every minute' + tail
  if (/^\*\/\d+$/.test(minute) && hour === '*') return `Every ${minute.slice(2)} minutes${tail}`
  if (c.minute.size === 1 && hour === '*') return 'Every hour' + tail
  if (c.minute.size === 1 && /^\*\/\d+$/.test(hour)) return `Every ${hour.slice(2)} hours${tail}`
  if (c.minute.size === 1 && c.hour.size <= 3) return `${days} at ${[...c.hour].map(h => clock(h, [...c.minute][0])).join(', ')}`
  if (c.minute.size === 1) return `${c.hour.size} times a day${tail}`
  return `On a schedule (${text})`
}
