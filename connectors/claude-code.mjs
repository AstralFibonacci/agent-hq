// Claude Code: the agents in ~/.claude/agents and in the project folders you name.
// Reads only the name, description and model at the top of each file. Never opens chats or transcripts.
//
//   "connect": { "claude-code": { "projects": ["~/code/shop"], "skills": ["weekly-report"] } }
//
// Skills are left out unless you name them, because most people have many and few of them are agents.
// Runs come from hook-claude-code.mjs, which you turn on yourself. See connectors/README.md.
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { home, tilde } from '../server/load.mjs'
import { frontmatter, firstLine, titleCase } from '../server/frontmatter.mjs'
import { slug } from '../web/model.js'

const MODELS = { opus: 'Opus', sonnet: 'Sonnet', haiku: 'Haiku' }

function agent(file, fallback) {
  const { data } = frontmatter(readFileSync(file, 'utf8')),
    name = data.name || fallback
  return {
    id: slug(name),
    name: titleCase(name),
    job: firstLine(data.description, 48),
    about: firstLine(data.description, 200),
    ai: 'Claude',
    model: MODELS[data.model] || undefined,
    file: tilde(file),
  }
}

export default async function claudeCode({ projects = [], skills = [] } = {}) {
  const agents = new Map(),
    problems = []
  for (const base of ['~', ...projects]) {
    const dir = path.join(home(base), '.claude', 'agents')
    if (base !== '~' && !existsSync(home(base))) {
      problems.push(`The claude-code connector can't find the project folder ${base}.`)
      continue
    }
    if (existsSync(dir))
      for (const f of readdirSync(dir, { recursive: true })
        .map(String)
        .filter(f => f.endsWith('.md'))
        .sort()) {
        const a = agent(path.join(dir, f), path.basename(f, '.md'))
        agents.set(a.id, a)
      }
  }
  for (const s of skills) {
    const file = ['~', ...projects].map(b => path.join(home(b), '.claude', 'skills', s, 'SKILL.md')).find(existsSync)
    if (file) {
      const a = agent(file, s)
      agents.set(a.id, a)
    } else problems.push(`The claude-code connector can't find a skill called "${s}".`)
  }
  return { agents: [...agents.values()], problems }
}
