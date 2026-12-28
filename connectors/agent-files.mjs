// A plain folder of markdown files, one file per agent. Works for any tool that keeps its agents this way.
// Uses the --- block at the top when there is one, otherwise the first heading and the first line under it.
//
//   "connect": { "agent-files": { "folder": "~/studio/agents" } }      or "folders": ["...", "..."]
//
// The block can set anything docs/DATA.md allows for an agent: name, job, role, unit, pod, reportsTo, shape...
// Every file in the folder goes on the chart, so point it at a folder that only holds agents.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { home, tilde } from '../server/load.mjs'
import { frontmatter, firstLine, titleCase } from '../server/frontmatter.mjs'
import { slug } from '../web/model.js'

const FIELDS = ['role', 'reportsTo', 'unit', 'pod', 'shape', 'ai', 'model', 'schedule', 'status', 'link']

export default async function agentFiles({ folder, folders = [] } = {}) {
  const agents = [],
    problems = [],
    all = [folder, ...folders].filter(Boolean)
  if (!all.length) return { problems: ['The agent-files connector needs a folder, like "agent-files": { "folder": "~/studio/agents" }.'] }
  for (const f of all) {
    const dir = home(f)
    if (!existsSync(dir) || !statSync(dir).isDirectory()) {
      problems.push(`The agent-files connector can't find the folder ${f}.`)
      continue
    }
    for (const file of readdirSync(dir)
      .filter(x => x.endsWith('.md') && !/^(readme|index)\.md$/i.test(x))
      .sort()) {
      const full = path.join(dir, file),
        { data, body } = frontmatter(readFileSync(full, 'utf8')),
        base = path.basename(file, '.md')
      const heading = body.match(/^#\s+(.+)$/m)?.[1].trim(),
        line = body
          .split('\n')
          .map(l => l.trim())
          .find(l => l && !/^[#>|`*-]/.test(l)),
        about = data.about || data.description || line
      const a = {
        id: slug(data.id || data.name || base),
        name: data.name
          ? data.name === slug(data.name)
            ? titleCase(data.name)
            : data.name
          : heading && heading.length <= 40
            ? heading
            : titleCase(base),
        job: data.job || firstLine(data.description || line, 48),
        about: firstLine(about, 200),
        file: tilde(full),
      }
      for (const k of FIELDS) if (data[k]) a[k] = data[k]
      if (data.tools)
        a.tools = data.tools
          .replace(/^\[|\]$/g, '')
          .split(',')
          .map(t => t.trim())
          .filter(Boolean)
      if (a.ai && /^(false|none|no)$/i.test(a.ai)) a.ai = false
      agents.push(a)
    }
  }
  return { agents, problems, always: true }
}
