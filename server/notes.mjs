// Notes on the Memory tab. Only reads folders you listed under "memory" with a "folder", and only .md files in them.
import { readdirSync, statSync, readFileSync, realpathSync } from 'node:fs'
import { createHash } from 'node:crypto'
import path from 'node:path'
import { home, tilde } from './load.mjs'

const cache = new Map() // folder -> { at, notes }
const SKIP = /^(node_modules|\..*)$/
function walk(dir, out, depth = 0) {
  let items
  try {
    items = readdirSync(dir, { withFileTypes: true })
  } catch {
    return out
  }
  for (const e of items) {
    if (SKIP.test(e.name) || out.length >= 20000) continue
    const p = path.join(dir, e.name)
    if (e.isDirectory() && depth < 12) walk(p, out, depth + 1)
    else if (e.isFile() && /\.md$/i.test(e.name)) out.push(p)
  }
  return out
}
function read(folder) {
  const had = cache.get(folder)
  if (had && Date.now() - had.at < 30000) return had.notes
  const notes = walk(home(folder), [])
    .flatMap(p => {
      try {
        const s = statSync(p),
          base = path.basename(p).replace(/\.md$/i, ''),
          up = path.basename(path.dirname(p))
        return [
          {
            id: createHash('sha1').update(p).digest('hex').slice(0, 12),
            p,
            t: Math.round(s.mtimeMs),
            title: /^(readme|index|skill|notes)$/i.test(base) ? `${up}, ${base.toLowerCase()}` : base,
          },
        ]
      } catch {
        return []
      }
    })
    .sort((a, b) => b.t - a.t)
  cache.set(folder, { at: Date.now(), notes })
  return notes
}
export function countNotes(m, problems) {
  let ok = false
  try {
    ok = statSync(home(m.folder)).isDirectory()
  } catch {}
  if (!ok) {
    problems.push(`The memory group "${m.name}" points at ${m.folder}, which isn't a folder on this computer.`)
    return { ...m, notes: 0 }
  }
  const notes = read(m.folder)
  return { ...m, notes: notes.length, updated: notes[0]?.t }
}

// Every note in the order the screen draws them: area by area, newest first.
export function listNotes(state, folders) {
  const areas = state.memory
  if (!areas.length || areas.some(a => !folders.get(a.name))) return { areas: [], notes: [] } // a group with only a number has no titles to show
  return {
    areas,
    notes: areas.flatMap((a, i) =>
      read(folders.get(a.name))
        .slice(0, a.n)
        .map(n => [n.id, n.title, n.t, i]),
    ),
  }
}
const all = folders => [...folders].flatMap(([area, folder]) => (folder ? read(folder).map(n => ({ ...n, area, folder })) : []))
const linksIn = text =>
  new Set(
    [...text.matchAll(/\[\[([^\]|#\n]+)/g), ...text.matchAll(/\]\(([^)\s:]+\.md)\)/g)]
      .map(m => {
        try {
          return path.basename(decodeURIComponent(m[1].trim())).replace(/\.md$/i, '').toLowerCase()
        } catch {
          return ''
        }
      })
      .filter(Boolean),
  )
const text = p => {
  try {
    return readFileSync(p, 'utf8')
  } catch {
    return ''
  }
}
export function readNote(id, folders) {
  const notes = all(folders),
    n = notes.find(n => n.id === id)
  if (!n) return null
  const root = realpathSync(home(n.folder))
  if (!realpathSync(n.p).startsWith(root + path.sep)) return null
  const body = text(n.p),
    name = q => path.basename(q.p).replace(/\.md$/i, '').toLowerCase(),
    byName = new Map(notes.map(q => [name(q), q.id])),
    to = {}
  for (const k of linksIn(body)) if (byName.has(k) && byName.get(k) !== id) to[k] = byName.get(k)
  const from = notes.length > 4000 ? [] : notes.filter(q => q.id !== id && linksIn(text(q.p)).has(name(n))).map(q => q.id)
  return {
    id,
    title: n.title,
    t: n.t,
    area: n.area,
    folder: path.dirname(path.relative(root, realpathSync(n.p))).replace(/^\.$/, ''),
    file: tilde(n.p),
    text: body.slice(0, 60000),
    more: body.length > 60000,
    to,
    links: [...new Set(Object.values(to))],
    from,
  }
}
export function findNotes(q, folders) {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean).slice(0, 6)
  if (!words.length) return { total: 0, hits: [] }
  const hits = all(folders)
    .flatMap(n => {
      const title = n.title.toLowerCase(),
        body = text(n.p),
        low = body.toLowerCase()
      if (!words.every(w => title.includes(w) || low.includes(w))) return []
      const i = low.indexOf(words[0])
      return [
        [
          words.filter(w => title.includes(w)).length,
          n,
          i < 0
            ? ''
            : body
                .slice(Math.max(0, i - 30), i + 90)
                .replace(/[#*_`>[\]|]/g, '')
                .replace(/\s+/g, ' ')
                .trim(),
        ],
      ]
    })
    .sort((a, b) => b[0] - a[0] || b[1].t - a[1].t)
  return { total: hits.length, hits: hits.slice(0, 1500).map(([, n, line]) => [n.id, line]) }
}
