#!/usr/bin/env node
// Agent HQ. One command starts it:  node hq.mjs
import { existsSync, mkdirSync, appendFileSync, openSync, readFileSync, writeFileSync } from 'node:fs'
import { spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import path from 'node:path'

const HELP = `Agent HQ

  node hq.mjs                      start it (your agents, or the demo if you have none yet)
  node hq.mjs --background         start it and leave it running
  node hq.mjs stop                 stop the one in the background
  node hq.mjs demo                 start the demo
  node hq.mjs find                 list the agents and jobs the connectors can see, by name only
  node hq.mjs check                check my-hq/ and say what's wrong in plain words
  node hq.mjs run <agent> -- ...   run a command and write down when it started, ended and if it worked
  node hq.mjs log <agent>          write down one finished run (add --failed, or --minutes 4)

  --port 5000   use another port       --open   open it in your browser`

const [major, minor] = process.versions.node.split('.').map(Number)
if (major < 20 || (major === 20 && minor < 11)) {
  console.error(`Agent HQ needs Node 20.11 or newer. You have ${process.versions.node}.`)
  process.exit(1)
}
const split = process.argv.indexOf('--'),
  args = process.argv.slice(2, split < 0 ? undefined : split),
  rest = split < 0 ? [] : process.argv.slice(split + 1)
const flag = name => {
  const i = args.indexOf('--' + name)
  if (i < 0) return null
  const v = args[i + 1]
  return v && !v.startsWith('--') ? v : true
}
const cmd = args[0]?.startsWith('--') || !args[0] ? 'start' : args[0]
const { load, ask, CONNECTORS, DIR } = await import('./server/load.mjs')
const write = row => {
  mkdirSync(DIR, { recursive: true })
  appendFileSync(path.join(DIR, 'runs.jsonl'), JSON.stringify(row) + '\n')
}

// Where the running server is written down, so "stop" and a second start can find it.
const NOTE = path.join(DIR, '.server')
const running = async () => {
  try {
    const { pid, url } = JSON.parse(readFileSync(NOTE, 'utf8'))
    await fetch(url + '/mode.js', { signal: AbortSignal.timeout(1500) })
    process.kill(pid, 0)
    return { pid, url }
  } catch {
    return null
  }
}
const show = url => {
  if (!flag('open')) return
  const opener = { darwin: 'open', win32: 'explorer' }[process.platform] || 'xdg-open'
  spawn(opener, [url], { stdio: 'ignore', detached: true }).on('error', () => {}).unref()
}

if (cmd === 'start' && flag('background')) {
  // A separate process that keeps going when the terminal or the agent that started it is gone.
  let now = await running()
  if (!now) {
    mkdirSync(DIR, { recursive: true })
    const log = openSync(path.join(DIR, 'server.log'), 'w')
    const port = flag('port') ? ['--port', flag('port')] : []
    spawn(process.execPath, [import.meta.filename, ...port], { detached: true, stdio: ['ignore', log, log] }).unref()
    for (let i = 0; i < 40 && !now; i++) {
      await new Promise(ok => setTimeout(ok, 250))
      now = await running()
    }
  }
  if (!now) {
    console.error(`It didn't start. The reason is in ${path.join(DIR, 'server.log')}`)
    process.exit(1)
  }
  console.log(`Your HQ is running at ${now.url}\nIt keeps running in the background. Stop it with: node hq.mjs stop`)
  show(now.url)
} else if (cmd === 'start' || cmd === 'demo') {
  const demo = cmd === 'demo' || !existsSync(path.join(DIR, 'hq.json'))
  const { serve } = await import('./server/server.mjs')
  const port = await serve({ port: +(flag('port') || process.env.AGENT_HQ_PORT || 4747), demo })
  const url = `http://localhost:${port}`
  if (demo) {
    console.log(`The demo is running at ${url}\nMake it yours: paste the prompt from SETUP-PROMPT.md into your coding agent.`)
  } else {
    writeFileSync(NOTE, JSON.stringify({ pid: process.pid, url }))
    const { state, problems } = await load()
    const agents = state.nodes.filter(n => !['you', 'desk'].includes(n.kind)).length
    console.log(`${agents} agents.${problems.length ? ` ${problems.length} to fix, run: node hq.mjs check` : ''}`)
    console.log(`Your HQ is running at ${url}`)
  }
  console.log('Only this computer can open it. Press Ctrl+C to stop.')
  show(url)
} else if (cmd === 'stop') {
  const now = await running()
  if (now) process.kill(now.pid)
  console.log(now ? 'Stopped.' : 'It is not running.')
} else if (cmd === 'check') {
  const { state, goals, problems, files } = await load(),
    n = k => state.nodes.filter(x => k.includes(x.kind)).length
  if (!files.length) {
    console.log(`There is no ${path.relative(process.cwd(), path.join(DIR, 'hq.json')) || 'hq.json'} yet. docs/DATA.md shows what goes in it.`)
    process.exit(1)
  }
  const many = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`
  const notes = state.memory.reduce((s, m) => s + m.n, 0)
  console.log(`Read ${files.join(', ')}.`)
  console.log(
    [
      many(n(['chief', 'commander', 'worker']), 'agent') + ' in ' + many(Object.keys(state.lanes).length, 'unit'),
      many(goals.goals.length, 'goal'),
      many(notes, 'note'),
      many(state.machines.length, 'machine'),
      many(state.capacity.length, 'AI plan'),
    ].join(', ') + '.',
  )
  if (state.found.length) console.log(`\nFound, but not on the chart: ${state.found.map(f => f.from).join(', ')}`)
  if (problems.length) {
    console.log(`\n${problems.length} to fix:`)
    problems.forEach(p => console.log('- ' + p))
    process.exit(1)
  }
  console.log('\nAll good.')
} else if (cmd === 'find') {
  const only = args[1] && !args[1].startsWith('--') ? [args[1]] : CONNECTORS
  for (const name of only) {
    if (name === 'agent-files' && !flag('folder')) {
      console.log('\nagent-files: give it a folder, like: node hq.mjs find agent-files --folder ~/studio/agents')
      continue
    }
    const problems = [],
      got = await ask(name, name === 'agent-files' ? { folder: flag('folder') } : true, problems)
    problems.push(...(got.problems || []))
    console.log(`\n${name}: ${got.agents?.length || 0} found`)
    for (const a of got.agents || [])
      console.log(`  ${name}:${a.id}${a.job ? `  ${a.job}` : ''}${a.schedule ? `  [${a.schedule}]` : ''}${a.status ? `  (${a.status})` : ''}`)
    problems.forEach(p => console.log('  ' + p))
  }
  console.log('\nTo link one, turn its connector on under "connect" in my-hq/hq.json and give the agent "from" with the name above.')
} else if (cmd === 'log' && args[1]) {
  const end = Date.now(),
    minutes = +(flag('minutes') || 1)
  write({ agent: args[1], start: new Date(end - minutes * 6e4).toISOString(), end: new Date(end).toISOString(), ok: !flag('failed') })
} else if (cmd === 'run' && args[1] && rest.length) {
  const id = randomUUID().slice(0, 8),
    start = new Date().toISOString()
  write({ id, agent: args[1], start })
  const done = code => {
      write({ id, end: new Date().toISOString(), ok: code === 0 })
      process.exit(code ?? 1)
    },
    child = spawn(rest[0], rest.slice(1), { stdio: 'inherit' })
  child.on('error', e => {
    console.error(e.message)
    done(127)
  })
  child.on('close', done)
  for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => child.kill(s))
} else console.log(HELP)
