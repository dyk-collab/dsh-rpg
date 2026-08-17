/**
 * Generating an adventurer's `agent.cordis.yml`.
 *
 * The roster GENERATES this file and never parses one back. That is a
 * deliberate boundary: preset assemblies may carry `!!js` tags and comments
 * that no round-trip through a YAML parser preserves, so reading one in order
 * to patch it would quietly rewrite parts the form never meant to touch.
 *
 * Instead the form owns the whole file, and a marker header records that. A
 * file without the marker has been taken over by hand and is never overwritten
 * — the escape hatch stays open, and taking it is irreversible by design.
 *
 * Only rows that register into HOST registries appear here, so none of them
 * needs an `isolate` realm. That is what makes generation safe: every row that
 * would need a realm (terminals, a private fs, workflows, compaction, plan
 * mode) is deliberately out of the form's reach.
 *
 * @module dsh-rpg-roster/assembly
 */

import { dump } from 'js-yaml'
import type { McpInput } from './types.ts'

/**
 * First line of every generated assembly. Its presence is the roster's
 * permission to overwrite; its absence means hands off.
 */
export const GENERATED_MARKER = '# @generated dsh-rpg-roster'

const HEADER = `${GENERATED_MARKER}
#
# This adventurer's composition is generated from his guild profile. Editing
# it here works, but DELETE THE FIRST LINE if you do — otherwise the next save
# from the guild overwrites your changes. Without that line the guild leaves
# this file alone forever and he becomes hand-managed.
#
# Only host-registering rows belong here, so none of them needs an isolate
# realm. Adding a service-providing row by hand without one publishes it
# process-globally and dsh will refuse to mount this preset.
`

/** One row of a cordis composition. */
interface Row {
  id: string
  name: string
  config?: Record<string, unknown>
}

/**
 * The tools every adventurer carries.
 *
 * The shell row is resolved against the host platform at generation time
 * rather than emitted as a `!!js` expression: this file is authored for this
 * machine, and keeping it free of executable config keeps generation total.
 */
function baseRows(): Row[] {
  const shell = process.platform === 'win32'
    ? { id: 'tool-pwsh', name: '@deepseek-ai/dsh-tool-pwsh' }
    : { id: 'tool-bash', name: '@deepseek-ai/dsh-tool-bash' }
  // Config here mirrors the shipped `standard` preset row for row. That is the
  // proof these rows mount: several carry REQUIRED config with no default
  // (`tool-fs-search.sampleOverCapGlobResults` is one), and omitting it fails
  // the whole preset at mount time rather than at generation time.
  return [
    { id: 'agent-instructions', name: '@deepseek-ai/dsh-agent-instructions', config: { maxBytes: 65536 } },
    shell,
    { id: 'tool-fs', name: '@deepseek-ai/dsh-tool-fs' },
    {
      id: 'tool-fs-search',
      name: '@deepseek-ai/dsh-tool-fs-search',
      config: { sampleOverCapGlobResults: false },
    },
    { id: 'tool-todo', name: '@deepseek-ai/dsh-tool-todo', config: { allowParallelInProgress: true } },
    { id: 'skill-filesystem', name: '@deepseek-ai/dsh-skill-filesystem' },
    { id: 'tool-skill', name: '@deepseek-ai/dsh-tool-skill' },
  ]
}

/** Project one MCP input onto its `dsh-mcp-client` row config. */
function mcpConfig(server: McpInput): Record<string, unknown> {
  if (server.transport === 'stdio') {
    return {
      serverName: server.serverName,
      transport: 'stdio',
      command: server.command,
      ...server.args === undefined ? {} : { args: [...server.args] },
      ...server.env === undefined ? {} : { env: { ...server.env } },
      ...server.cwd === undefined ? {} : { cwd: server.cwd },
    }
  }
  return {
    serverName: server.serverName,
    transport: 'streamable-http',
    url: server.url,
    ...server.headers === undefined ? {} : { headers: { ...server.headers } },
  }
}

/**
 * Render one adventurer's complete assembly file.
 * @param persona - his persona instruction; becomes the `dsh-persona` row.
 * @param mcpServers - the MCP servers he can reach, one row each.
 * @returns the file content, marker header included.
 */
export function renderAssembly(persona: string, mcpServers: readonly McpInput[] = []): string {
  const rows: Row[] = [
    // His identity, shadowing the deployment persona for his agents only.
    { id: 'persona', name: '@deepseek-ai/dsh-persona', config: { text: persona } },
    ...baseRows(),
    ...mcpServers.map(server => ({
      id: `mcp-${server.serverName}`,
      name: '@deepseek-ai/dsh-mcp-client',
      config: mcpConfig(server),
    })),
  ]
  return `${HEADER}\n${dump(rows, { lineWidth: 100, noRefs: true })}`
}

/**
 * Whether a stored assembly is still the roster's to overwrite.
 * @param content - the file as stored.
 * @returns true when the generation marker is intact.
 */
export function isRosterGenerated(content: string): boolean {
  return content.startsWith(GENERATED_MARKER)
}
