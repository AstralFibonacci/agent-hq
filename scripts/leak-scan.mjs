#!/usr/bin/env node
// Looks for anything private before this repo is pushed: in every file, every file name, the hidden data inside
// pictures and videos, and every version of every file in the git history.
//
//   node scripts/leak-scan.mjs                       checks for paths, emails, keys, hostnames and ids
//   node scripts/leak-scan.mjs --terms ~/private.txt also checks your own list of names, one per line, kept OUTSIDE the repo
//
// A line in the list matches as a whole word, any case. Start it with = to match the exact case. Lines starting with # are skipped.
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { homedir, hostname, userInfo } from 'node:os'
import path from 'node:path'
import { inflateSync } from 'node:zlib'

const ROOT = path.join(import.meta.dirname, '..')
const git = (...a) => execFileSync('git', a, { cwd: ROOT, maxBuffer: 1e9 })
const safe = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const word = (s, flags = 'gi') => new RegExp(`(?<![A-Za-z0-9])${safe(s)}(?![A-Za-z0-9]|'t)`, flags)

const RULES = [
  ['a home folder path', /\/(?:Users|home)\/(?!you\b|name\b)[A-Za-z][\w.-]*/g],
  ['a Windows home path', /[A-Z]:\\Users\\\w+/g],
  ['a temp folder path', /\/(?:private\/)?(?:tmp|var\/folders)\/[\w-]{3,}/g],
  ['an email address', /[\w.+-]+@[\w-]+\.[a-z]{2,}/gi],
  ['a private network address', /\b(?:10\.\d+|192\.168|100\.(?:6[4-9]|[7-9]\d|1[01]\d|12[0-7])|172\.(?:1[6-9]|2\d|3[01]))\.\d+\.\d+\b/g],
  ['a private hostname', /\b[\w-]+\.(?:ts\.net|local|lan|internal)\b/g],
  ['a key or token', /\b(?:sk-[\w-]{16,}|gh[pousr]_\w{20,}|github_pat_\w{20,}|xox[abps]-[\w-]{10,}|AKIA[0-9A-Z]{16}|AIza[\w-]{30,}|eyJ[\w-]{20,}\.[\w-]{10,}|vcp_\w{20,})/g],
  ['a private key', /-----BEGIN [A-Z ]*PRIVATE KEY-----/g],
  ['a long id', /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi],
  ['a private document link', /docs\.google\.com\/\w+|drive\.google\.com|notion\.so\/|slack\.com\/archives/g],
]
// This computer's own names, worked out here so they never have to be written down.
for (const s of new Set([userInfo().username, path.basename(homedir()), hostname(), hostname().split('.')[0]])) if (s.length > 3) RULES.push(['this computer or account', word(s)])
const at = process.argv.indexOf('--terms')
if (at > 0) for (const l of readFileSync(process.argv[at + 1], 'utf8').split('\n').map(l => l.trim())) if (l && l[0] !== '#') RULES.push(['a private name', l[0] === '=' ? word(l.slice(1), 'g') : word(l)])

// Public on purpose: the author, the blog post, the commit address and the example addresses.
const FINE = [new RegExp(safe('jankrokos.com/blog/hq-for-ai-agents'), 'g'), /137961282\+AstralFibonacci@users\.noreply\.github\.com/g, /noreply@(?:anthropic|github)\.com/g, /\w*:?\w+@example\.com/g, /git@github\.com/g]
const MEDIA = /\.(png|jpe?g|gif|webp|mp4|mov|webm|woff2?|ico)$/i, found = new Map(); let looked = 0

function check(where, text) {
  looked++; for (const f of FINE) text = text.replace(f, ' ')
  for (const [what, rule] of RULES) for (const m of text.matchAll(rule)) { const k = `${where}: ${what}: ${m[0].slice(0, 80)}`; found.set(k, (found.get(k) || 0) + 1) }
}
// Pictures and videos: read the named text parts, not the pixels.
function hidden(name, data) {
  let out = ''
  if (/\.png$/i.test(name)) for (let i = 8; i + 8 < data.length; ) { const n = data.readUInt32BE(i), type = data.toString('latin1', i + 4, i + 8), body = data.subarray(i + 8, i + 8 + n); if (!['IHDR', 'IDAT', 'PLTE', 'IEND', 'tRNS'].includes(type)) { out += ` ${type} ${body.toString('latin1')}`; const z = body.indexOf(0); if (/^[zi]TXt$/.test(type)) try { out += inflateSync(body.subarray(z + 2)).toString() } catch { } } i += 12 + n }
  else if (/\.gif$/i.test(name)) for (let i = data.indexOf('\x21\xfe', 0, 'latin1'); i >= 0 && i < data.length; i = data.indexOf('\x21\xfe', i + 2, 'latin1')) out += ' ' + data.toString('latin1', i + 3, i + 3 + data[i + 2])
  else if (/\.(mp4|mov)$/i.test(name)) { const walk = (a, b, d) => { for (let i = a; i + 8 <= b; ) { const n = data.readUInt32BE(i) || b - i, type = data.toString('latin1', i + 4, i + 8); if (n < 8) break; if (['moov', 'trak', 'mdia', 'minf', 'edts'].includes(type) && d < 6) walk(i + 8, Math.min(b, i + n), d + 1); else if (type !== 'mdat' && !['stbl'].includes(type)) out += ` ${type} ${data.toString('latin1', i + 8, Math.min(b, i + n, i + 20000))}`; i += n } }; walk(0, data.length, 0) }
  else out = '' // fonts are checked by their license file
  return out
}
const look = (where, name, data) => { check(where + ' (name)', name); MEDIA.test(name) ? check(where + ' (hidden data)', hidden(name, data)) : check(where, data.toString('utf8')) }

const files = git('ls-files', '-co', '--exclude-standard', '-z').toString().split('\0').filter(f => f && existsSync(path.join(ROOT, f)))
for (const f of files) look(f, f, readFileSync(path.join(ROOT, f)))
let commits = [], blobs = 0
try { commits = git('rev-list', '--all').toString().split('\n').filter(Boolean) } catch { }
if (commits.length) {
  check('commit messages and authors', git('log', '--all', '--format=%an <%ae> %cn <%ce>%n%B').toString())
  const seen = new Set()
  for (const line of git('rev-list', '--all', '--objects').toString().split('\n')) { const [id, ...n] = line.split(' '), name = n.join(' '); if (!name || seen.has(id + name)) continue; seen.add(id + name); if (git('cat-file', '-t', id).toString().trim() !== 'blob') continue; blobs++; look(`history ${id.slice(0, 7)} ${name}`, name, git('cat-file', 'blob', id)) }
}
console.log(`Looked at ${files.length} files, ${commits.length} commits and ${blobs} file versions with ${RULES.length} rules.`)
if (found.size) { console.log(`\n${found.size} to look at:`); for (const [k, n] of found) console.log(`- ${k}${n > 1 ? ` (${n} times)` : ''}`); process.exit(1) }
console.log('Nothing private found.')
