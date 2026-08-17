/**
 * The browser half's only channel to the host.
 *
 * Every guild fact lives in the Node process; this file is the whole of how
 * the panel reaches it. One POST shape, one error shape, no client-side state
 * about the board beyond what a call returns.
 *
 * @module dsh-rpg-client/client/api
 */

/** Where the host mounted the guild bridge. */
const ROUTE = '/api/rpg'

/** A refusal the host explained. Its message is written for a human to read. */
export class GuildApiError extends Error {
  constructor(readonly code: string, message: string, readonly status: number) {
    super(message)
    this.name = 'GuildApiError'
  }
}

/**
 * Invoke one guild operation.
 *
 * Domain refusals arrive as a 422 carrying the host's own reason, and are
 * rethrown with that reason intact — the panel is expected to show it verbatim
 * rather than substitute a generic failure (VISION.md, principle 5).
 * @param op - operation name, e.g. `quest.accept`.
 * @param args - named arguments for that operation.
 * @returns the operation's data payload.
 */
export async function call<T>(op: string, args?: Record<string, unknown>): Promise<T> {
  let response: Response
  try {
    response = await fetch(ROUTE, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ op, ...args === undefined ? {} : { args } }),
    })
  } catch (error: unknown) {
    throw new GuildApiError('Unreachable', `公会没有应答：${String(error)}`, 0)
  }
  const body = await response.json().catch(() => undefined) as
    | { ok: true; data: T }
    | { ok: false; error: { name: string; message: string } }
    | undefined
  if (body === undefined) {
    throw new GuildApiError('Malformed', `公会返回了无法解析的应答（HTTP ${response.status}）`, response.status)
  }
  if (!body.ok) throw new GuildApiError(body.error.name, body.error.message, response.status)
  return body.data
}

/** One continent a quest can be set on. */
export interface Continent {
  readonly id: string
  readonly title: string
  readonly path: string
}

/** One adventurer as the roster presents him. */
export interface Adventurer {
  readonly id: string
  readonly name: string
  readonly description?: string
  readonly model: { provider: string; model: string; reasoningEffort?: string }
  readonly gold: number
  readonly completed: number
  readonly failed: number
  readonly inProgress: number
  readonly createdAt: string
  readonly unusable?: string
  readonly handEdited: boolean
  readonly pendingRestart?: string
}

/** Where a quest stands. */
export type QuestStatus = 'open' | 'assigned' | 'active' | 'review' | 'done' | 'failed'

/** One posted quest. */
export interface Quest {
  readonly id: string
  readonly title: string
  readonly brief: string
  readonly bounty: number
  readonly workspaceId: string
  readonly status: QuestStatus
  readonly adventurerId?: string
  readonly sessionId?: string
  readonly reworkCount: number
  readonly createdAt: string
  readonly updatedAt: string
  readonly settledAt?: string
}

/** One review comment. */
export interface Comment {
  readonly id: string
  readonly questId: string
  readonly kind: 'note' | 'rework'
  readonly body: string
  readonly createdAt: string
}

/** The whole board in one read. */
export interface Board {
  readonly adventurers: readonly Adventurer[]
  readonly quests: readonly Quest[]
  readonly continents: readonly Continent[]
}

/** Read the roster, the board, and the available continents together. */
export const readBoard = (): Promise<Board> => call<Board>('board')

/** One model a provider offers. */
export interface ModelInfo {
  readonly id: string
  readonly name: string
}

/** One provider route with the models it serves. */
export interface ProviderInfo {
  readonly id: string
  readonly name: string
  readonly models: readonly ModelInfo[]
  /** Why this provider's catalogue could not be read, when that happened. */
  readonly error?: string
}

/** Read the provider/model catalogue for the recruit form's picker. */
export const readModels = (): Promise<{ providers: readonly ProviderInfo[] }> =>
  call<{ providers: readonly ProviderInfo[] }>('models')

/** One skill carried in an adventurer's own preset directory. */
export interface SkillInput {
  readonly name: string
  readonly content: string
}

/** One MCP server he can reach. Stdio only in the form; HTTP goes through the file. */
export interface McpInput {
  readonly transport: 'stdio'
  readonly serverName: string
  readonly command: string
  readonly args?: readonly string[]
}

/** Everything the form states about an adventurer. */
export interface AdventurerInput {
  readonly name: string
  readonly description?: string
  readonly persona: string
  readonly model: { provider: string; model: string }
  readonly skills?: readonly SkillInput[]
  readonly mcpServers?: readonly McpInput[]
}
