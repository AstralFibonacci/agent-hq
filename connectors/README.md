# Connectors

A connector looks at one place where agents live and says what it sees. Each one is a single small file you can read in a minute. They only read, and they only run when you turn them on under `connect` in `my-hq/hq.json`:

```json
"connect": {
  "claude-code": { "projects": ["~/code/shop"] },
  "schedules": true,
  "agent-files": { "folder": "~/studio/agents" },
  "t3-code": true
}
```

| Connector | Reads | Never reads |
|---|---|---|
| `claude-code` | Name, description and model of the agents in `~/.claude/agents` and in the projects you name. Skills only if you name them. | Chats, transcripts, settings |
| `schedules` | Name and schedule of crontab and launchd jobs, and if the last launchd run worked | The commands are never shown or passed on |
| `agent-files` | Markdown files in a folder you pick | Anything outside that folder |
| `t3-code` | Titles, schedules and run times of T3 Code tasks | Prompts and messages |

`node hq.mjs find` shows what each one sees. To put something on the chart, give an agent `"from": "schedules:stock-check"`, or give it the same `id`. Things that were found but not placed show up on the Today tab.

## Run tracking for Claude Code

`hook-claude-code.mjs` writes one line when a subagent starts and one when it stops: which agent, and when. Nothing about what it said. Add this to `hooks` in `~/.claude/settings.json`:

```json
"SubagentStart": [{ "hooks": [{ "type": "command", "command": "node ~/agent-hq/connectors/hook-claude-code.mjs" }] }],
"SubagentStop":  [{ "hooks": [{ "type": "command", "command": "node ~/agent-hq/connectors/hook-claude-code.mjs" }] }]
```

## Write your own

Save a file here that exports one function. The file name is the connector's name. It gets the options from `connect` and gives back any parts of the [data format](../docs/DATA.md):

```js
// connectors/my-tool.mjs
export default async function myTool(options) {
  return {
    agents: [{ id: 'writer', name: 'Writer', job: 'First drafts', schedule: '0 7 * * *' }],
    runs: [{ agent: 'my-tool:writer', start: '2027-01-31T07:00:00Z', end: '2027-01-31T07:04:00Z', ok: true }],
  }
}
```

Use `my-tool:writer` for the agent in runs. Return `problems: ['...']` to say something in plain words. Set `always: true` if everything you return belongs on the chart. The page asks again every few seconds, so keep it quick.

Or let your agent write it: "Read connectors/README.md and docs/DATA.md in my agent-hq folder, then write a connector for (your tool). Names, schedules and run times only."
