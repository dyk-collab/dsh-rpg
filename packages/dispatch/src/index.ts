/**
 * `ctx.rpgDispatch` — the arm that turns a board entry into real work.
 *
 * Everything that touches dsh's agent machinery lives here: creating the
 * session on the right continent, composing the adventurer, delivering the
 * brief, and resuming him when a review sends work back. The guild service
 * holds the records; this drives the sessions.
 *
 * @module dsh-rpg-dispatch
 */

import { randomUUID } from 'node:crypto'
import { Service, type Context } from '@deepseek-ai/cordis'
import { installModelSelection, type AgentHandle, type ModelSelection } from '@deepseek-ai/dsh-agent'
import { createUserMessage, ReasoningEffortId } from '@deepseek-ai/dsh-llm'
import { SessionId } from '@deepseek-ai/dsh-session'
import { WorkspaceId } from '@deepseek-ai/dsh-workspace'
import {
  QuestUnassignedError,
  UnknownAdventurerError,
  UnknownQuestError,
  type AdventurerId,
  type AdventurerModel,
  type QuestId,
  type QuestView,
} from 'dsh-rpg-core'
import {
  AdventurerNotComposableError,
  ContinentMissingError,
  QuestHasNoSessionError,
  UnknownContinentError,
} from './errors.ts'

declare module '@deepseek-ai/cordis' {
  interface Context {
    /** Sends quests out on real sessions and sends review feedback back. */
    rpgDispatch: DispatchService
  }
}

/** How an adventurer's scoped world gets assembled at agent creation. */
interface Composition {
  /** The preset his session records as the composition it started under. */
  readonly agentPreset?: string
  /** The `setup(agentCtx)` hook that installs his model and mounts his preset. */
  readonly setup: (agentCtx: Context) => Promise<void>
}

/** One quest currently out, tracked until its turn ends. */
interface Outing {
  readonly questId: QuestId
  readonly handle: AgentHandle
}

/**
 * The dispatch service.
 *
 * It owns exactly one long-lived listener — on `session/event` — and a table of
 * quests currently out. A quest's turn ending is what closes an outing: the
 * board moves to `review` and the agent is released, because a review is a
 * human decision window that may last days and pinning a live agent for it is
 * not reasonable (VISION.md).
 */
export class DispatchService extends Service {
  static inject = ['rpgGuild', 'agents', 'workspaceRegistry']

  private readonly outings = new Map<string, Outing>()

  constructor(ctx: Context) {
    super(ctx, 'rpgDispatch')

    // One listener for every outing: a quest's turn ending is its hand-in.
    ctx.on('session/event', (session, event) => {
      if (event.type !== 'turn/end') return
      const outing = this.outings.get(session.id)
      if (outing === undefined) return
      this.outings.delete(session.id)
      void this.handIn(outing).catch((error: unknown) => {
        ctx.logger?.warn?.('rpg-dispatch: hand-in failed for %s: %o', outing.questId, error)
      })
    })
  }

  /**
   * Send an assigned quest out.
   *
   * Creates the session on the continent's own directory, composes the
   * adventurer (his model and his preset, in one setup hook), records the
   * session against the continent, and delivers the brief. The board is only
   * moved to `active` after the brief is actually in his inbox, so it never
   * claims work that is not running.
   * @param questId - the assigned quest to send out.
   * @returns the quest, now active.
   * @throws {UnknownQuestError} / {QuestUnassignedError} for an unusable quest.
   * @throws {UnknownContinentError} / {ContinentMissingError} when its continent is gone.
   * @throws {AdventurerNotComposableError} when his preset cannot be composed.
   */
  async setOut(questId: QuestId): Promise<QuestView> {
    const quest = this.ctx.rpgGuild.getQuest(questId)
    if (quest === undefined) throw new UnknownQuestError(questId)
    if (quest.adventurerId === undefined) throw new QuestUnassignedError(questId)
    const adventurer = this.ctx.rpgGuild.getAdventurer(quest.adventurerId)
    if (adventurer === undefined) throw new UnknownAdventurerError(quest.adventurerId)

    const workspace = this.ctx.workspaceRegistry.get(WorkspaceId(quest.workspaceId))
    if (workspace === undefined) throw new UnknownContinentError(questId, quest.workspaceId)
    if (await workspace.status() !== 'ok') {
      throw new ContinentMissingError(quest.workspaceId, workspace.path)
    }

    const sessionId = SessionId(`session-${randomUUID()}`)
    const composition = await this.compose(quest.adventurerId, adventurer.model)
    const handle = await this.ctx.agents.create({
      sessionId,
      // The cwd lands in the session's immutable header, and attachSession
      // re-validates it against the workspace's canonical path.
      meta: {
        cwd: workspace.path,
        ...composition.agentPreset === undefined ? {} : { agentPreset: composition.agentPreset },
      },
      agentOptions: { provider: adventurer.model.provider, model: adventurer.model.model },
      setup: composition.setup,
    })

    try {
      await workspace.attachSession(sessionId)
    } catch (error: unknown) {
      // An agent nobody can find from the board is worse than no agent.
      await handle.dispose()
      throw error
    }

    this.outings.set(sessionId, { questId, handle })
    handle.agent.followup(createUserMessage({
      content: [{ type: 'text', text: quest.brief }],
      source: { kind: 'user' },
    }))
    return await this.ctx.rpgGuild.markActive(questId, sessionId)
  }

  /**
   * Send review feedback back into a quest's session and put it back to work.
   *
   * Order is load-bearing: the comment is recorded first so it survives a
   * failed delivery, the text is delivered second, and only a delivery that
   * landed moves the board back to `active`. A failure therefore leaves the
   * quest in review with the feedback preserved for a retry, rather than
   * claiming work that never resumed.
   *
   * The text arrives as an ordinary user message. It must read as review
   * feedback and nothing else — no bounty, no "sent back", no game layer
   * (VISION.md, principle 3).
   * @param questId - the quest under review.
   * @param body - the feedback to send him.
   * @returns the quest, active again.
   * @throws {QuestHasNoSessionError} when the quest never set out.
   */
  async sendBack(questId: QuestId, body: string): Promise<QuestView> {
    const quest = this.ctx.rpgGuild.getQuest(questId)
    if (quest === undefined) throw new UnknownQuestError(questId)
    if (quest.adventurerId === undefined) throw new QuestUnassignedError(questId)
    if (quest.sessionId === undefined) throw new QuestHasNoSessionError(questId)
    const adventurer = this.ctx.rpgGuild.getAdventurer(quest.adventurerId)
    if (adventurer === undefined) throw new UnknownAdventurerError(quest.adventurerId)

    await this.ctx.rpgGuild.addComment(questId, 'rework', body)

    const sessionId = SessionId(quest.sessionId)
    const handle = await this.reopen(sessionId, quest.adventurerId, adventurer.model)
    this.outings.set(sessionId, { questId, handle })
    handle.agent.followup(createUserMessage({
      content: [{ type: 'text', text: body }],
      source: { kind: 'user' },
    }))
    return await this.ctx.rpgGuild.markActive(questId, sessionId)
  }

  // ── internals ──────────────────────────────────────────────────────────────

  /**
   * Resume a released session, or adopt it when it is somehow still live.
   *
   * The resumed agent is composed exactly as a fresh one is. It joins his
   * preset's CURRENT generation, so a preset edited during the review reaches
   * him here — usually what you want after sending work back, and a documented
   * consequence rather than an accident (VISION.md).
   */
  private async reopen(
    sessionId: SessionId,
    adventurerId: AdventurerId,
    model: AdventurerModel,
  ): Promise<AgentHandle> {
    const composition = await this.compose(adventurerId, model)
    return await this.ctx.agents.resume({
      resumeSessionId: sessionId,
      agentOptions: { provider: model.provider, model: model.model },
      setup: composition.setup,
    })
  }

  /**
   * Build the `setup(agentCtx)` that gives an agent this adventurer's world.
   *
   * Both halves go in one hook, selection before mount — the order the
   * first-party gateway uses. `setup` is the only supported place to mount a
   * preset: only there is the agent still unpublished, so a refusal rolls the
   * whole creation back instead of leaving a half-composed session.
   *
   * A deployment with no preset roster still composes: the adventurer gets his
   * model and the deployment's own prompt and tools. That is a roster-less
   * deployment, not an error.
   */
  private async compose(adventurerId: AdventurerId, model: AdventurerModel): Promise<Composition> {
    // The durable record stores a plain string so it never depends on dsh's
    // brand; the brand is applied here, at the boundary where dsh consumes it.
    const selection: ModelSelection = {
      provider: model.provider,
      model: model.model,
      ...model.reasoningEffort === undefined
        ? {}
        : { reasoningEffort: ReasoningEffortId(model.reasoningEffort) },
    }
    const install = (agentCtx: Context): void => {
      installModelSelection(agentCtx, { current: { ...selection }, assembled: undefined })
    }

    const presets = this.ctx.get('agentPresets')
    if (presets === undefined) {
      return { setup: (agentCtx: Context) => { install(agentCtx); return Promise.resolve() } }
    }

    const preset = await presets.resolve(adventurerId).catch((error: unknown) => {
      throw new AdventurerNotComposableError(adventurerId, String(error))
    })
    if (preset.broken !== undefined) {
      throw new AdventurerNotComposableError(adventurerId, preset.broken)
    }

    return {
      agentPreset: preset.id,
      setup: async (agentCtx: Context) => {
        install(agentCtx)
        // Mount failures are reported with their reason rather than left raw:
        // this is where a composition problem actually surfaces, because
        // mounting is the only way to find out and mounting has side effects
        // (an MCP row connects, and a stdio one spawns a process), so nothing
        // upstream is allowed to "check" by mounting speculatively.
        await presets.mount(agentCtx, preset.id).catch((error: unknown) => {
          throw new AdventurerNotComposableError(adventurerId, String(error))
        })
      },
    }
  }

  /**
   * Close one outing: the board moves to review and the agent is released.
   *
   * Releasing is the point — a review may sit for days, and {@link sendBack}
   * resumes the session from its durable log when it is time to continue.
   */
  private async handIn(outing: Outing): Promise<void> {
    try {
      await this.ctx.rpgGuild.markDelivered(outing.questId)
    } finally {
      await outing.handle.dispose()
    }
  }
}

export * from './errors.ts'
export default DispatchService
