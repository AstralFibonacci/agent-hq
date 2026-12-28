// The local server. It only listens on this computer, only answers this page, and never changes your agents.
import http from 'node:http'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { load } from './load.mjs'
import { listNotes, readNote, findNotes } from './notes.mjs'

const WEB = path.join(import.meta.dirname, '..', 'web')
const FILES = [
  'index.html',
  'app.js',
  'goals.js',
  'gl.js',
  'shaders.js',
  'model.js',
  'cron.js',
  'demo.js',
  'mode.js',
  'style.css',
  'goals.css',
  'setup-prompt.txt',
  'icon.png',
  'fonts/mona.woff2',
]
const TYPE = {
  html: 'text/html; charset=utf-8',
  js: 'text/javascript; charset=utf-8',
  css: 'text/css; charset=utf-8',
  txt: 'text/plain; charset=utf-8',
  woff2: 'font/woff2',
  png: 'image/png',
}
const SAFE = {
  'cache-control': 'no-store',
  'x-content-type-options': 'nosniff',
  'x-frame-options': 'DENY',
  'referrer-policy': 'no-referrer',
  'content-security-policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'",
}

export function serve({ port, demo }) {
  let kept = null,
    at = 0,
    busy = null
  const hq = () =>
    kept && Date.now() - at < 2500
      ? kept
      : (busy ||= load({ remember: true })
          .then(h => {
            kept = h
            at = Date.now()
            return h
          })
          .finally(() => (busy = null)))
  const folders = h => new Map(h.state.memory.map(m => [m.name, h.memoryFolders.get(m.name)]))
  const api = {
    state: async () => (await hq()).state,
    goals: async () => (await hq()).goals,
    notes: async () => {
      const h = await hq()
      return listNotes(h.state, folders(h))
    },
    note: async q => readNote(q.get('id'), folders(await hq())),
    find: async q => findNotes(String(q.get('q') || '').slice(0, 120), folders(await hq())),
  }
  const server = http.createServer(async (q, s) => {
    const send = (code, type, body) => {
        s.writeHead(code, { ...SAFE, 'content-type': type })
        s.end(body)
      },
      json = (code, o) => send(code, 'application/json', JSON.stringify(o))
    try {
      const own = [`localhost:${server.address().port}`, `127.0.0.1:${server.address().port}`],
        site = q.headers['sec-fetch-site']
      if (!own.includes(q.headers.host)) return json(403, { error: 'Open this page on the computer it runs on.' })
      if (q.method !== 'GET') return json(405, { error: 'This server only reads.' })
      const url = new URL(q.url, 'http://x'),
        name = url.pathname.slice(1) || 'index.html'
      if (name.startsWith('api/')) {
        if (site && site !== 'same-origin' && site !== 'none') return json(403, { error: 'Not allowed' })
        const f = !demo && Object.hasOwn(api, name.slice(4)) && api[name.slice(4)],
          got = f && (await f(url.searchParams))
        return got ? json(200, got) : json(404, { error: 'Not found' })
      }
      if (name === 'mode.js' && !demo) return send(200, TYPE.js, "export const MODE = 'yours'\n")
      if (!FILES.includes(name)) return json(404, { error: 'Not found' })
      send(200, TYPE[name.split('.').pop()], readFileSync(path.join(WEB, name)))
    } catch (e) {
      json(500, { error: e.message })
    }
  })
  return new Promise((ok, no) => {
    let next = port
    server.on('error', e => (e.code === 'EADDRINUSE' && next < port + 20 ? server.listen(++next, '127.0.0.1') : no(e)))
    server.on('listening', () => ok(server.address().port))
    server.listen(next, '127.0.0.1')
  })
}
