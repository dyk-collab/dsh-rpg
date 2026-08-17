/**
 * The guild's API bridge: one JSON route the browser half calls.
 *
 * dsh's own `/api` gateway serves a fixed, generated method map that a
 * third-party plugin cannot extend, and its typert generator is wired into
 * dsh's build. The documented alternative is the one taken here: the web
 * server is a bare carrier with a named-route registry, and "other plugins
 * register every functional route, including the `/api` bridge". So the guild
 * brings its own.
 *
 * Posture matches the carrier it sits on: loopback by default, no auth, no
 * origin policy — exactly the exposure dsh's own gateway has. Binding the
 * server to `0.0.0.0` exposes this route too.
 *
 * @module dsh-rpg-api
 */

import type { IncomingMessage, ServerResponse } from 'node:http'
import type { Context } from '@deepseek-ai/cordis'
// Imported for its `Context` augmentation: this package registers the route.
import '@deepseek-ai/dsh-host-webserver'
import { WorkspaceId } from '@deepseek-ai/dsh-workspace'
import { AdventurerId, GuildError, QuestId } from 'dsh-rpg-core'
import { DispatchError } from 'dsh-rpg-dispatch'
import { RosterError } from 'dsh-rpg-roster'
import { serveAssets } from './assets.ts'

export const name = 'rpg-api'
export const inject = ['webServer', 'rpgGuild', 'rpgDispatch', 'rpgRoster', 'workspaceRegistry']

/** Where the guild's bridge lives. Prefix, so one handler serves every op. */
const ROUTE = '/api/rpg'

/** Refuse bodies past this; the biggest legitimate payload is a persona or brief. */
const MAX_BODY_BYTES = 1_000_000

/** One request: an operation name and its named arguments. */
interface Envelope {
  readonly op: string
  readonly args?: Record<string, unknown>
}

/** Read and parse a JSON request body, bounded. */
async function readJson(req: IncomingMessage): Promise<Envelope> {
  const chunks: Buffer[] = []
  let size = 0
  for await (const chunk of req) {
    const buf = chunk as Buffer
    size += buf.length
    if (size > MAX_BODY_BYTES) throw new SyntaxError('request body is too large')
    chunks.push(buf)
  }
  const parsed: unknown = JSON.parse(Buffer.concat(chunks).toString('utf8'))
  if (typeof parsed !== 'object' || parsed === null || typeof (parsed as Envelope).op !== 'string') {
    throw new SyntaxError('expected {"op": string, "args"?: object}')
  }
  return parsed as Envelope
}

function send(res: ServerResponse, status: number, body: unknown): void {
  const payload = JSON.stringify(body)
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': Buffer.byteLength(payload),
    // The board is live state; a cached answer would show a stale board.
    'cache-control': 'no-store',
  })
  res.end(payload)
}

/** Read one required string argument. */
function str(args: Record<string, unknown> | undefined, key: string): string {
  const value = args?.[key]
  if (typeof value !== 'string' || value === '') {
    throw new SyntaxError(`missing required string argument "${key}"`)
  }
  return value
}

/**
 * A domain refusal is an answer, not a server fault.
 *
 * Every guild, dispatch and roster error carries a reason written for a human,
 * so they are reported as 422 with that reason intact rather than flattened
 * into a 500 — the board is expected to show the refusal (VISION.md,
 * principle 5).
 */
function isDomainRefusal(error: unknown): boolean {
  return error instanceof GuildError || error instanceof DispatchError || error instanceof RosterError
}

export function apply(ctx: Context): void {
  // The browser half's display faces. Separate route, separate module: it is
  // a read-only file server with none of the bridge's semantics.
  serveAssets(ctx)

  /** Every operation the browser half can invoke. */
  const ops: Record<string, (args: Record<string, unknown> | undefined) => Promise<unknown>> = {
    /**
     * One read for the whole panel: roster, board, and the continents a quest
     * can be posted against. A single round trip keeps the three consistent
     * with each other, which three separate reads would not guarantee.
     */
    board: async () => ({
      adventurers: await ctx.rpgRoster.list(),
      quests: ctx.rpgGuild.listQuests(),
      continents: ctx.workspaceRegistry.list().map(workspace => ({
        id: workspace.id,
        title: workspace.title,
        path: workspace.path,
      })),
    }),

    /** Providers and their models, for the recruit form's model picker. */
    models: async () => {
      const llm = ctx.get('llm')
      if (llm === undefined) return { providers: [] }
      return {
        providers: await Promise.all(llm.listProviders().map(async provider => ({
          id: provider.id,
          name: provider.name ?? provider.id,
          // A provider whose catalog cannot be read is listed with the reason
          // rather than dropped: an empty picker with no explanation is worse.
          ...await llm.listModels(provider.id).then(
            models => ({ models: models.map(m => ({ id: m.id, name: m.name })) }),
            (error: unknown) => ({ models: [], error: String(error) }),
          ),
        }))),
      }
    },

    'quest.comments': async args => ctx.rpgGuild.listComments(QuestId(str(args, 'questId'))),

    'quest.post': async args => await ctx.rpgGuild.post({
      title: str(args, 'title'),
      brief: str(args, 'brief'),
      bounty: Number(args?.['bounty'] ?? 0),
      workspaceId: WorkspaceId(str(args, 'workspaceId')),
    }),

    'quest.assign': async args => await ctx.rpgGuild.assign(
      QuestId(str(args, 'questId')),
      AdventurerId(str(args, 'adventurerId')),
    ),

    'quest.unassign': async args => await ctx.rpgGuild.unassign(QuestId(str(args, 'questId'))),

    /** Send an assigned quest out on a real session. */
    'quest.setOut': async args => await ctx.rpgDispatch.setOut(QuestId(str(args, 'questId'))),

    /** Archive a review comment. Never reaches the model. */
    'quest.note': async args => await ctx.rpgGuild.addComment(
      QuestId(str(args, 'questId')),
      'note',
      str(args, 'body'),
    ),

    /** Send review feedback back into the session and put the quest back to work. */
    'quest.sendBack': async args => await ctx.rpgDispatch.sendBack(
      QuestId(str(args, 'questId')),
      str(args, 'body'),
    ),

    'quest.accept': async args => await ctx.rpgGuild.accept(QuestId(str(args, 'questId'))),
    'quest.fail': async args => await ctx.rpgGuild.fail(QuestId(str(args, 'questId'))),

    'adventurer.recruit': async args => await ctx.rpgRoster.recruit(
      AdventurerId(str(args, 'id')),
      (args?.['profile'] ?? {}) as Parameters<Context['rpgRoster']['recruit']>[1],
    ),

    'adventurer.reconfigure': async args => await ctx.rpgRoster.reconfigure(
      AdventurerId(str(args, 'id')),
      (args?.['profile'] ?? {}) as Parameters<Context['rpgRoster']['reconfigure']>[1],
    ),

    'adventurer.dismiss': async args => await ctx.rpgRoster.dismiss(AdventurerId(str(args, 'id'))),
  }

  ctx.effect(() => ctx.webServer.register({
    kind: 'prefix',
    path: ROUTE,
    handler: async (req, res) => {
      if (req.method !== 'POST') {
        send(res, 405, { ok: false, error: { name: 'MethodNotAllowed', message: 'use POST' } })
        return
      }
      let envelope: Envelope
      try {
        envelope = await readJson(req)
      } catch (error: unknown) {
        send(res, 400, { ok: false, error: { name: 'BadRequest', message: String(error) } })
        return
      }
      const op = ops[envelope.op]
      if (op === undefined) {
        send(res, 404, {
          ok: false,
          error: { name: 'UnknownOperation', message: `no operation "${envelope.op}"` },
        })
        return
      }
      try {
        send(res, 200, { ok: true, data: await op(envelope.args) })
      } catch (error: unknown) {
        const named = error instanceof Error ? error : new Error(String(error))
        const status = isDomainRefusal(error) ? 422 : error instanceof SyntaxError ? 400 : 500
        if (status === 500) ctx.logger?.warn?.('rpg-api: %s failed: %o', envelope.op, error)
        send(res, status, { ok: false, error: { name: named.name, message: named.message } })
      }
    },
  }))
}
