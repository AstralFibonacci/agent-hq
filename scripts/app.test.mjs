// npm test     Runs everything on made-up data in a temporary home folder.
import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, chmodSync, realpathSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { model, clean } from '../web/model.js'
import { nextCron, sayCron } from '../web/cron.js'
import { hq as demo, api as demoApi } from '../web/demo.js'

const ROOT = path.join(import.meta.dirname, '..'), HOME = realpathSync(mkdtempSync(path.join(tmpdir(), 'agent-hq-'))), DIR = path.join(HOME, 'my-hq'), BIN = path.join(HOME, 'bin')
const put = (file, text) => { const p = path.join(HOME, file); mkdirSync(path.dirname(p), { recursive: true }); writeFileSync(p, typeof text === 'string' ? text : JSON.stringify(text)) }
put('bin/crontab', '#!/bin/sh\ncat <<X\nMAILTO=nobody\n# Stock check\n0 7 * * * /usr/bin/python3 ~/jobs/stock.py --token hunter2\n*/30 * * * * TOKEN=hunter2 node ~/jobs/inbox-sorter.mjs https://u:hunter2@example.com\n15 6 * * 1-5 node ~/agent-hq/hq.mjs run menu -- ~/jobs/menu.sh\nX\n'); put('bin/launchctl', '#!/bin/sh\nprintf "PID\\tStatus\\tLabel\\n-\\t1\\tcom.example.backup\\n"\n')
chmodSync(path.join(BIN, 'crontab'), 0o755); chmodSync(path.join(BIN, 'launchctl'), 0o755)
const env = { ...process.env, HOME, AGENT_HQ_DIR: DIR, PATH: BIN + path.delimiter + process.env.PATH }
const hq = (...a) => { try { return execFileSync(process.execPath, [path.join(ROOT, 'hq.mjs'), ...a], { env, encoding: 'utf8', stdio: 'pipe' }) } catch (e) { return e.stdout + e.stderr } }

test('cron says and finds the next run', () => {
  const from = new Date(2027, 0, 29, 12, 0) // a Friday
  assert.equal(sayCron('0 7 * * 1-5'), 'Weekdays at 7:00 AM'); assert.equal(sayCron('*/15 * * * *'), 'Every 15 minutes'); assert.equal(sayCron('nope'), null)
  assert.equal(nextCron('0 7 * * 1-5', from), +new Date(2027, 1, 1, 7, 0)); assert.equal(nextCron('30 12 * * *', from), +new Date(2027, 0, 29, 12, 30))
})
test('a bare list of agents is enough', () => {
  const { state, problems } = model({ agents: ['Researcher', 'Writer'] })
  assert.deepEqual(problems, []); assert.equal(state.nodes.filter(n => n.kind === 'worker').length, 2); assert.equal(state.nodes[0].kind, 'you')
})
test('units and pods follow who reports to whom', () => {
  const { state, problems } = model({ agents: [{ name: 'Chief', role: 'chief' }, { name: 'Shop Commander', role: 'commander', reportsTo: 'chief' }, { name: 'Lead', role: 'pod lead', pod: 'Stock', reportsTo: 'shop-commander' }, { name: 'Counter', reportsTo: 'lead' }] })
  const n = state.nodes.find(n => n.id === 'counter'); assert.deepEqual(problems, []); assert.equal(n.lane, 'shop'); assert.equal(n.group, 'Stock')
})
test('mistakes get a plain sentence and never crash', () => {
  const say = clean({ agent: [], agents: [{ name: 'A', reportsTo: 'B' }, { name: 'B', reportsTo: 'A' }, { name: 'C', reportsTo: 'Bb' }, { nme: 'x' }, 5], units: [{ name: 'U', color: 'red' }], goals: [{ title: 'G', target: 'many' }], tabs: ['todya'] }).problems.join('\n')
  for (const part of ['Did you mean "agents"', 'loop', 'Did you mean "b"', 'needs a "name"', 'Write colors like', "isn't a number", 'Did you mean "today"']) assert.ok(say.includes(part), part + '\n' + say)
  for (const junk of [null, 5, [], 'x', { agents: {} }, { agents: [null] }, { agents: ['A'], runs: [{}], goals: [null], vision: 3, memory: [{}], ai: [{ name: 'x' }], machines: 'no' }]) model(junk)
})
test('failed runs change how an agent looks', () => {
  const now = Date.now(), run = (h, ok) => ({ agent: 'a', start: now - h * 36e5, end: now - h * 36e5 + 6e4, ok })
  const look = runs => model({ agents: ['A'], runs }, now).state.nodes.find(n => n.id === 'a')
  assert.equal(look([run(3, false), run(2, false)]).state, 'broken'); assert.equal(look([run(3, true), run(2, false)]).state, 'retrying'); assert.equal(look([{ agent: 'a', start: now - 6e4 }]).running, true)
})
test('the demo has no problems and its notes open', async () => {
  assert.deepEqual(clean(demo()).problems, []); const { notes } = await demoApi('notes'), n = await demoApi('note?id=' + notes[10][0]); assert.ok(n.text)
})
test('the setup prompt is the same everywhere', () => {
  const text = readFileSync(path.join(ROOT, 'web/setup-prompt.txt'), 'utf8').trim(); for (const f of ['SETUP-PROMPT.md', 'README.md']) assert.ok(readFileSync(path.join(ROOT, f), 'utf8').includes(text), f)
})
test('connectors read names and schedules, and never pass on a command', async () => {
  put('.claude/agents/story-finder.md', '---\nname: story-finder\ndescription: Finds five stories a day. Use it every morning.\nmodel: sonnet\n---\nSecret sauce'); put('shop/.claude/agents/label.md', '---\nname: label\ndescription: >\n  Writes labels\n  for tins\n---\n')
  put('team/writer.md', '# Writer\n\nWrites the first draft.\n'); put('team/boss.md', '---\nname: Boss\nrole: chief\n---\n')
  if (process.platform === 'darwin') put('Library/LaunchAgents/com.example.backup.plist', '<?xml version="1.0"?><!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd"><plist version="1.0"><dict><key>Label</key><string>com.example.backup</string><key>ProgramArguments</key><array><string>hunter2</string></array><key>StartInterval</key><integer>7200</integer></dict></plist>')
  const db = path.join(HOME, 't3.sqlite'); let t3 = true
  try {
    const { DatabaseSync } = await import('node:sqlite'), d = new DatabaseSync(db)
    d.exec("create table scheduled_tasks (task_id text, title text, prompt text, enabled integer, schedule_json text, model_selection_json text, thread_id text, next_run_at text, last_run_at text, last_run_status text); create table orchestration_v2_projection_runs (run_id text, thread_id text, status text, requested_at text, completed_at text, payload_json text)")
    const ago = h => new Date(Date.now() - h * 36e5).toISOString(), t = d.prepare('insert into scheduled_tasks values (?,?,?,?,?,?,?,?,?,?)')
    t.run('1', 'Morning tea report', 'hunter2', 1, '{"type":"fixed_time","timeOfDay":"07:30","weekdays":[1,2,3,4,5]}', '{"instanceId":"codex","model":"some-model"}', 'th1', ago(-3), ago(2), 'completed'); t.run('2', 'Old job', 'hunter2', 0, '{"type":"interval","everyMs":7200000}', '{}', null, null, ago(30), 'failed'); t.run('3', 'One time', 'hunter2', 1, '{"type":"once"}', '{}', null, null, null, 'never')
    d.prepare('insert into orchestration_v2_projection_runs values (?,?,?,?,?,?)').run('r1', 'th1', 'completed', ago(2), ago(1.9), 'hunter2'); d.close()
  } catch { t3 = false }
  put('my-hq/hq.json', { agents: [{ name: 'Finder', from: 'claude-code:story-finder' }, { name: 'Stock', reportsTo: 'boss', from: 'schedules:stock' }, { name: 'Tea report', from: 't3-code:morning-tea-report' }, 'Menu'], connect: { 'claude-code': { projects: ['~/shop'] }, schedules: true, 'agent-files': { folder: '~/team' }, ...(t3 && { 't3-code': { db } }) }, ignore: ['claude-code:label'], memory: [{ name: 'Team notes', folder: '~/team' }] })
  const server = spawn(process.execPath, [path.join(ROOT, 'hq.mjs'), '--port', '4890'], { env }), url = await new Promise(ok => server.stdout.on('data', d => { const m = String(d).match(/http:\S+/); if (m) ok(m[0]) }))
  try {
    const raw = await (await fetch(url + '/api/state')).text(), s = JSON.parse(raw), by = id => s.nodes.find(n => n.id === id)
    assert.deepEqual(s.problems, []); assert.ok(!raw.includes('hunter2'), 'a secret got through')
    assert.equal(by('finder').job, 'Finds five stories a day'); assert.equal(by('finder').model, 'Sonnet'); assert.equal(by('stock').cadence, 'Every day at 7:00 AM'); assert.equal(by('menu').cadence, 'Weekdays at 6:15 AM'); assert.equal(by('boss').kind, 'chief'); assert.equal(by('writer').job, 'Writes the first draft')
    if (t3) { assert.equal(by('tea-report').ai, 'Codex'); assert.equal(by('tea-report').cadence, 'Weekdays at 7:30 AM'); assert.ok(by('tea-report').last) }
    const found = s.found.map(f => f.from); assert.ok(found.includes('schedules:inbox-sorter')); assert.ok(!found.includes('claude-code:label')); if (process.platform === 'darwin') assert.ok(found.includes('schedules:backup'))
    const { notes } = await (await fetch(url + '/api/notes')).json(); assert.equal(notes.length, 2); assert.equal((await (await fetch(url + '/api/note?id=' + notes[0][0])).json()).area, 'Team notes')
    assert.equal((await fetch(url + '/api/state', { method: 'POST' })).status, 405); assert.equal((await fetch(url + '/../hq.mjs')).status, 404); assert.equal((await fetch(url + '/api/state', { headers: { 'sec-fetch-site': 'cross-site' } })).status, 403)
  } finally { server.kill() }
})
test('run, log and the hook write down runs', () => {
  put('my-hq/runs.jsonl', ''); hq('run', 'menu', '--', process.execPath, '-e', '1'); hq('run', 'menu', '--', process.execPath, '-e', 'process.exit(3)'); hq('log', 'stock', '--minutes', '4')
  for (const [e, extra] of [['SubagentStart', {}], ['SubagentStop', { last_assistant_message: 'hunter2' }]]) execFileSync(process.execPath, [path.join(ROOT, 'connectors/hook-claude-code.mjs')], { env, input: JSON.stringify({ hook_event_name: e, agent_id: 'x1', agent_type: 'story-finder', ...extra }) })
  const text = readFileSync(path.join(DIR, 'runs.jsonl'), 'utf8'), rows = text.trim().split('\n').map(l => JSON.parse(l)); assert.equal(rows.length, 7); assert.deepEqual([rows[1].ok, rows[3].ok, rows[4].agent, rows[5].agent], [true, false, 'stock', 'claude-code:story-finder']); assert.ok(!text.includes('hunter2')); assert.match(hq('check'), /All good/)
})
test('a broken file says where to look', () => { put('my-hq/hq.json', '{\n "agents": [\n  "A"\n  "B"\n ]\n}'); assert.match(hq('check'), /hq\.json can't be read\. Look near line 4/) })
