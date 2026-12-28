# The setup prompt

Copy this whole block into Claude Code, Codex or any coding agent on your computer.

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

The same text is in `web/setup-prompt.txt`, which is what the demo page copies.
