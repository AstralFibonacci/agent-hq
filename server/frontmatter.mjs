// The block between --- lines at the top of a markdown file, as simple name: value pairs.
export function frontmatter(text) {
  const m = text.match(/^﻿?---\r?\n([\s\S]*?)\r?\n---/),
    out = {}
  if (!m) return { data: out, body: text }
  let key = null
  for (const line of m[1].split(/\r?\n/)) {
    const pair = line.match(/^([\w-]+):\s*(.*)$/)
    if (pair) {
      key = pair[1]
      const v = pair[2].trim()
      out[key] = /^[>|][+-]?$/.test(v) ? '' : v.replace(/^(["'])([\s\S]*)\1$/, '$2')
    } else if (key && /^\s+\S/.test(line)) out[key] = `${out[key]} ${line.trim().replace(/^- /, '')}`.trim()
  }
  return { data: out, body: text.slice(m[0].length) }
}
// The first sentence, short enough for a label.
export const firstLine = (s, max = 60) => {
  const t = String(s || '')
    .replace(/\\n/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .split(/(?<=[.!?])\s/)[0]
    .replace(/[.]$/, '')
  return t.length <= max ? t : t.slice(0, max).replace(/\s+\S*$/, '') + '…'
}
export const titleCase = s =>
  String(s)
    .replace(/[-_]+/g, ' ')
    .trim()
    .replace(/^./, c => c.toUpperCase())
