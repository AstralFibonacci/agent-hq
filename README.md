# Agent HQ

One screen for every AI agent you run. It shows them as an org chart, with their goals, their memory, the machines they run on, a replay of the last 24 hours and how much of each AI plan is left.

[![Agent HQ: the demo, the setup prompt, and a new HQ filling in](docs/media/agent-hq.gif)](https://agent-hq-demo-five.vercel.app)

**[Open the demo](https://agent-hq-demo-five.vercel.app)**. The companies in it are made up. [Watch the full walkthrough](docs/media/agent-hq.mp4) (80 seconds, no sound).

## Set it up

Paste this into Claude Code, Codex or any coding agent on your computer. It looks at the agents you already have, asks you three questions at most, suggests an org chart, and waits for your yes before it writes anything.

```text
Set up Agent HQ for me. It's one screen that shows all my AI agents as an org chart. It runs on this computer only.

Rules
- Never upload or send anything. Never open secrets, keys, .env files, passwords, chats, transcripts or message contents. Names, descriptions, schedules and run times are enough. If you think you need more, ask me first.
- Don't run, change or schedule any agent I already have unless I say yes to that exact change.
- Ask me three questions at most, all in one message.

Steps
1. Get it: git clone https://github.com/AstralFibonacci/agent-hq ~/agent-hq (skip this if it's already there). It needs Node 20.11 or newer. There is nothing to install. Read ~/agent-hq/docs/DATA.md.
2. See what I have: node ~/agent-hq/hq.mjs find. It lists my Claude Code agents, cron and launchd jobs and T3 Code tasks, by name only. Then look in my project folders for more agents: .claude/agents folders and markdown files that describe one.
3. Ask your questions. Good ones: what should it call me, which projects are the big ones, and is there anything to leave out.
4. Show me the org chart you suggest as a short text tree: a Chief of Staff on top, one Commander per project, pods under them, then the agents. Keep my agents' own names. Mark every role that doesn't exist yet as (new). Then stop and wait for my yes.
5. After my yes, write ~/agent-hq/my-hq/hq.json. For each new role, copy the matching file from ~/agent-hq/starter into ~/agent-hq/my-hq/roles and fill it in. If a project's README states a goal and a number, use it and tell me where it came from. Never make up goals, runs or numbers. Leave out what you don't know, and leave all five tabs on, even the empty ones.
6. Run node ~/agent-hq/hq.mjs check and fix what it says until it says "All good".
7. Start it and open it in my browser: node ~/agent-hq/hq.mjs --background --open
8. Tell me in a few lines what's on the screen, what isn't linked yet, and how to start it again. Then offer run tracking as the next step, but don't turn it on without my yes.
```

Prefer to do it by hand? You need Node 20.11 or newer and nothing else.

```bash
git clone https://github.com/AstralFibonacci/agent-hq ~/agent-hq
cd ~/agent-hq
node hq.mjs
```

That opens the demo until you have a file called `my-hq/hq.json`. The smallest one that works is `{ "agents": ["Researcher", "Writer"] }`. Everything else is in [docs/DATA.md](docs/DATA.md).

| Command | What it does |
|---|---|
| `node hq.mjs` | Starts it at http://localhost:4747. Add `--background` to leave it running, and `node hq.mjs stop` to stop it |
| `node hq.mjs find` | Lists the agents and jobs it can see, by name only |
| `node hq.mjs check` | Says what's wrong in your file, in plain words |
| `node hq.mjs run <agent> -- <command>` | Runs a command and writes down when it ran and if it worked |
| `node hq.mjs demo` | Starts the demo |

## How linking works

1. **Your file.** `my-hq/hq.json` says who is on the chart and who reports to whom. Your agent writes it, or you do.
2. **Connectors.** Small files that look at one place and report names, schedules and run times. There are four: Claude Code agents, cron and launchd jobs, a folder of markdown agent files, and T3 Code. You turn on the ones you want. See [connectors/README.md](connectors/README.md).
3. **Runs.** Agents light up when they log a start and an end. Put `node ~/agent-hq/hq.mjs run <agent> --` in front of a job, or turn on the Claude Code hook.

Using something else? Ask your agent to write a connector. The format fits on one page.

The HQ only looks. It never starts, stops or messages an agent. Buttons like "New route" and "Pause" write the request for you and copy it, and you paste it to the agent you want.

## How I set mine up

[![The org chart in the demo. Every company in it is made up.](docs/media/agent-hq.png)](docs/media/agent-hq.mp4)

I built this for myself first. I have about 50 agents. A Chief of Staff sits on top, each project has a Commander under it, and the agents work in small pods under each Commander.

I make the big decisions with the Chief of Staff, and it passes them down. Every pod's goal adds up to its Commander's goal, and those add up to the goal for the year.

This repo is the same screen with made-up data. For more on how it works, [I wrote about it here](https://jankrokos.com/blog/hq-for-ai-agents/).

## Best practices

- **Start with what you have.** Put your real agents on the chart first. Add a Chief of Staff and Commanders when you feel the need.
- **One Commander per project, one goal per Commander.**
- **Give every goal a limit and a "new route if" line.** That's what lets an agent change course without asking you.
- **Keep the maker and the judge apart.** The agent that made something shouldn't score it.
- **Track runs early.** A chart without runs is a drawing. With runs you see what's stuck.
- **Pause what doesn't help.** Set `"status": "paused"` and see if you miss it.
- **Leave gaps empty.** If a number hasn't been counted, leave it out. The screen says "Not counted yet".

The [starter](starter) folder has role files for a Chief of Staff, a Commander, a pod lead and a worker, plus an empty goal file.

## Make it your own

Most changes are one line in `my-hq/hq.json`. The page updates by itself.

| To change | Do this |
|---|---|
| The title | `"name": "Rosa's HQ"` |
| What it calls you | `"you": "Rosa"` |
| An agent's name or job | `"name"` and `"job"` on that agent |
| Its shape | `"shape": "watches"` (or `leads`, `builds`, `judges`, `ships`, `answers`) |
| A color | `"color": "#8b6cff"` on the unit |
| The tabs and their order | `"tabs": ["agents", "today", "goals"]` |
| Goals | Add one to `"goals"`. It needs a `title`, and usually a `now`, a `target` and a `route` |
| A new source | Add a file to [connectors](connectors). About 20 lines is enough |
| The glass and the sky | The sliders button at the top right |

To go further, the page is plain JavaScript with no build step. `web/app.js` is the screen, `web/shaders.js` draws the skyline and the faces, `web/style.css` is the look.

## Privacy

- It runs on your computer and only your computer can open it. There is no account, no tracking and no server of ours.
- It never uploads anything. The page can't load or send anything outside your machine.
- Connectors read names, descriptions, schedules and run times. They don't open chats, keys or settings, and they never show the command behind a job.
- Notes are read only from folders you list, and only when you open the Memory tab.
- `my-hq/` is ignored by git, so your data stays out of commits. If you put a copy online yourself, everyone with the link sees what's in it.

## License

MIT, see [LICENSE](LICENSE). The font, Mona Sans by GitHub, has its own license: the SIL Open Font License, in [web/fonts/OFL.txt](web/fonts/OFL.txt).
