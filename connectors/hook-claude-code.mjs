#!/usr/bin/env node
// A Claude Code hook. Each time a subagent starts or stops, it adds one line to my-hq/runs.jsonl:
// which agent, and when. It never looks at what was said.
//
// Turn it on by adding this to "hooks" in ~/.claude/settings.json (use your own path):
//   "SubagentStart": [{ "hooks": [{ "type": "command", "command": "node ~/agent-hq/connectors/hook-claude-code.mjs" }] }],
//   "SubagentStop":  [{ "hooks": [{ "type": "command", "command": "node ~/agent-hq/connectors/hook-claude-code.mjs" }] }]
import { appendFileSync, mkdirSync } from 'node:fs'
import path from 'node:path'
import { slug } from '../web/model.js'

const DIR = process.env.AGENT_HQ_DIR || path.join(import.meta.dirname, '..', 'my-hq')
let input = ''
for await (const chunk of process.stdin) input += chunk
try {
  const { hook_event_name: event, agent_id: id, agent_type: type } = JSON.parse(input),
    now = new Date().toISOString()
  const row =
    event === 'SubagentStart' ? { id, agent: `claude-code:${slug(type)}`, start: now } : event === 'SubagentStop' ? { id, end: now, ok: true } : null
  if (row && id) {
    mkdirSync(DIR, { recursive: true })
    appendFileSync(path.join(DIR, 'runs.jsonl'), JSON.stringify(row) + '\n')
  }
} catch {} // a hook must never get in the way of the agent
