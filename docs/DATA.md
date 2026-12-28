# The data format

Everything on the screen comes from one folder, `my-hq/`, next to `hq.mjs`. Git ignores it, so your data never ends up in a commit.

| File | What it is |
|---|---|
| `my-hq/hq.json` | The main file. The only one you need. |
| `my-hq/*.json` | Extra files in the same format. They get added to `hq.json`, so two agents never have to edit the same file. |
| `my-hq/runs.jsonl` | One line per run. Any agent or script can add a line. |
| `my-hq/roles/*.md` | Role files for your agents, if you want to keep them here. |

After any change, run `node hq.mjs check`. It says what's wrong in plain words. The page updates by itself a few seconds later.

## The smallest file that works

```json
{ "agents": ["Researcher", "Writer", "Inbox"] }
```

## A small real one

```json
{
  "name": "Rosa's HQ",
  "you": "Rosa",
  "units": [{ "id": "bakery", "name": "Bakery", "color": "#4c7dff" }],
  "agents": [
    { "id": "chief", "name": "Chief of Staff", "role": "chief" },
    { "id": "bakery-commander", "name": "Bakery Commander", "role": "commander", "unit": "bakery", "reportsTo": "chief" },
    { "id": "menu", "name": "Menu", "job": "Writes the menu", "reportsTo": "bakery-commander", "pod": "Shop", "schedule": "0 6 * * *" },
    { "id": "flour-check", "name": "Flour check", "from": "schedules:flour-check", "reportsTo": "bakery-commander", "pod": "Stock" }
  ],
  "connect": { "schedules": true }
}
```

Every part below is optional except `agents`. Leave out what you don't have. Never fill a gap with a made-up number.

## agents

| Field | What it does |
|---|---|
| `name` | Needed. What shows on the screen. |
| `id` | Short name used everywhere else. Made from `name` if you leave it out. |
| `job` | Two to four words, like `"Finds stories"`. |
| `about` | One sentence on what it does. |
| `role` | `chief`, `commander`, `pod lead` or `worker` (the default). One chief, one commander per unit. |
| `reportsTo` | The `id` of the agent above it. |
| `unit` | The project it belongs to. Taken from whoever it reports to if you leave it out. |
| `pod` | The small team inside the unit. |
| `shape` | `leads`, `builds`, `judges`, `ships`, `answers` or `watches`. Guessed from the name and job if you leave it out. |
| `ai`, `model` | Like `"Claude"` and `"Opus"`. Use `"ai": false` for a plain script. |
| `schedule` | Five cron parts like `"0 7 * * 1-5"`, or words like `"Every day"`. Cron also gives you the next run. |
| `next` | The next run, if you know it and there is no cron schedule. |
| `status` | Usually worked out from the runs. Set it to force one: `ok`, `working`, `paused`, `failing`, `retrying`, `always on`. |
| `tools` | A list, like `["Email", "Calendar"]`. |
| `file` | Where its role file is. Shown in the details and added to the prompts you copy. |
| `link` | A web address for an Open button. |
| `report` | Its last update: `{ "at": "2027-01-31T08:00", "text": "Markdown is fine." }`. The chief's report is the brief on the Today tab. |
| `from` | Links it to something a connector found, like `"claude-code:writer"`. What you write here wins over what the connector says. |

No chief? You sit in the middle. No commander? The unit still shows, with an empty spot where the commander goes.

## Runs

Add one line to `my-hq/runs.jsonl` when a run ends:

```json
{"agent":"menu","start":"2027-01-31T06:00:00Z","end":"2027-01-31T06:04:00Z","ok":true}
```

Or two lines with the same `id`, one at the start and one at the end. That way the agent lights up while it works:

```json
{"id":"a1","agent":"menu","start":"2027-01-31T06:00:00Z"}
{"id":"a1","end":"2027-01-31T06:04:00Z","ok":true}
```

You don't have to write these by hand:

- **Any command or cron job:** put `node ~/agent-hq/hq.mjs run menu --` in front of it. The job runs exactly as before, and the start, end and result get written down.
- **An agent that can run a command:** end its instructions with `node ~/agent-hq/hq.mjs log menu --minutes 4`. Add `--failed` when it didn't work.
- **Claude Code subagents:** turn on the hook in [connectors/hook-claude-code.mjs](../connectors/hook-claude-code.mjs).

Two failed runs in a row show the agent as broken. One shows it as retrying.

## units

`id`, `name`, `color` (like `#4c7dff`) and `about`, one line. The order in the list is the order on the screen. A unit that agents mention but isn't listed gets added with the next free color.

## goals

```json
{
  "id": "week-orders", "level": "week", "unit": "bakery", "owner": "bakery-commander",
  "title": "40 cake orders this week", "now": 12, "target": 40,
  "route": "Ask everyone who bought bread last week.",
  "limit": "No discounts",
  "newRouteIf": "Under 15 by Wednesday night",
  "feeds": "month-orders", "team": ["menu"]
}
```

| Field | What it does |
|---|---|
| `level` | `week`, `month` or `year`. |
| `title`, `now`, `target` | The number you're trying to hit. Leave `now` out if nobody counted yet. |
| `start` | Where the number began, if that wasn't zero. |
| `measure` | `"$"`, `"%"` or a word like `"orders"`. |
| `route` | How to get there. |
| `limit` | What it can't cross. |
| `newRouteIf` | When to stop and try another way. |
| `feeds` | The `id` of the bigger goal it adds up to. |
| `pod` | Makes it a pod goal. Set `owner` to the agent that leads the pod. |
| `owner`, `team` | Who owns it and who works on it. |
| `period` | `"2027-01-25"` for a week, `"2027-01"` for a month, `"2027"` for a year. Left out means now. |
| `status` | `"stopped"` keeps the card but greys it out. |
| `setBy`, `setAt` | Shown under the owner. |
| `steps` | For a yearly goal, a bar chart of the way there: `[{ "name": "Feb", "value": 200 }]`. |

## vision, journal, reviews

```json
{
  "vision": { "title": "Bread people walk across town for.", "text": ["One line more, if you need it."],
    "beliefs": [["Say it early", "Bad news on Monday is cheaper."]],
    "steps": [["Look", "Read what is there."], ["Cut", "Drop the rest."]], "line": "Ask before you send, spend or delete." },
  "journal": [{ "at": "2027-01-31T18:00", "agent": "bakery-commander", "goal": "week-orders", "text": "12 orders. The bread list works." }],
  "reviews": [{ "level": "week", "period": "2027-01-25", "unit": "bakery", "well": ["..."], "bad": ["..."], "learned": ["..."], "next": ["..."] }]
}
```

## memory

Each entry is a group of notes. One note is one dot.

- `{ "name": "My notes", "folder": "~/notes" }` counts the markdown files in that folder and lets you search and read them on the page. They stay where they are.
- `{ "name": "My notes", "notes": 340, "updated": "2027-01-31" }` shows only the number.

Add `unit` for its color and `group` for a heading. If one group only has a number, titles are off for all of them.

## machines

`name`, `kind` (`laptop`, `desktop`, `mini`, `phone` or `server`), `about`, `ok` (true or false, leave it out if it doesn't report), `status` (a word or two) and `jobs`: `[{ "name": "Backup", "agent": "backup", "ok": true, "running": false }]`. The `schedules` connector adds this computer for you.

## ai

How much of each plan is left this week: `{ "name": "Claude", "left": 64, "resets": "2027-02-02T09:00" }`. The server writes down each change, so the graph fills in over time.

## asks

Questions waiting for you: `{ "agent": "menu", "title": "Menu has a question", "text": "Rye or spelt?" }`.

## The rest

- `name` is the title in the corner, `you` is what it calls you.
- `tabs` picks the tabs and their order: `["agents", "today", "goals"]`.
- `connect` turns on connectors. See [connectors/README.md](../connectors/README.md).
- `ignore` hides things a connector found: `["schedules:printer-helper"]`.
- Anything that starts with `_` is skipped, so `"_note": "..."` works as a comment.
