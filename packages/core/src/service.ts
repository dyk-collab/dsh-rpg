/**
 * `ctx.rpgGuild` — the guild's records, its state machine, and settlement.
 *
 * This service owns what dsh does not know. It never creates a session, never
 * touches a preset directory, and never speaks to a model: dispatch drives
 * sessions, the roster owns preset files, and this holds the board.
 *
 * @module dsh-rpg-core/service
 */

import { randomUUID } from 'node:crypto'
import { Service, type Context } from '@deepseek-ai/cordis'
import type { Domain, KvTable } from '@deepseek-ai/dsh-storage-domain'
import {
  guildDomainSpec,
  type AdventurerRecord,
  type CommentRecord,
  type LedgerEntryRecord,
  type QuestRecord,
} from './spec.ts'
import {
  AdventurerBusyError,
  AdventurerExistsError,
  IllegalTransitionError,
  InvalidAdventurerIdError,
  QuestUnassignedError,
  UnknownAdventurerError,
  UnknownQuestError,
} from './errors.ts'
import {
  ADVENTURER_ID_RE,
  AdventurerId,
  CommentId,
  LedgerEntryId,
  QuestId,
  TERMINAL_QUEST_STATUSES,
  type AdventurerModel,
  type AdventurerView,
  type CommentKind,
  type CommentView,
  type LedgerEntryView,
  type PostQuestInput,
  type QuestStatus,
  type QuestView,
} from './types.ts'

declare module '@deepseek-ai/cordis' {
  interface Context {
    /** The adventurers' guild: roster records, the quest board, and the ledger. */
    rpgGuild: GuildService
  }
}

/**
 * Where a quest may go from where it stands. The board's rules live in this
 * one table so every surface refuses the same moves.
 *
 * `assigned -> open` is unassignment, legal only before setting out.
 * `review -> active` is a rework. `done` and `failed` are terminal.
 */
const LEGAL_TRANSITIONS: Readonly<Record<QuestStatus, readonly QuestStatus[]>> = {
  open: ['assigned', 'failed'],
  assigned: ['open', 'active', 'failed'],
  active: ['review', 'failed'],
  review: ['active', 'done', 'failed'],
  done: [],
  failed: [],
}

/**
 * The ledger id a quest's payout occupies.
 *
 * Deterministic on purpose: `done` is terminal and only acceptance pays, so a
 * quest has at most one payout for its whole life. Deriving the id means a
 * retried settlement overwrites its own entry instead of minting a second one,
 * which is what makes the two-write settlement safe to repeat after a crash.
 */
function payoutIdFor(questId: QuestId): LedgerEntryId {
  return LedgerEntryId(`payout-${questId}`)
}

/**
 * The guild service. Reads are synchronous from the domain's authoritative
 * memory; every write is queued on one operation chain so a multi-table
 * mutation cannot interleave with another.
 */
export class GuildService extends Service {
  static inject = ['storageDomain']

  private domain?: Domain<typeof guildDomainSpec>
  private tail: Promise<unknown> = Promise.resolve()

  constructor(ctx: Context) {
    super(ctx, 'rpgGuild')
  }

  /** Open the guild domain and hand its teardown to the owning fiber. */
  protected async [Service.init](): Promise<void> {
    const domain = await this.ctx.storageDomain.open(guildDomainSpec)
    this.ctx.effect(() => () => domain.close(), 'rpgGuild.domainClose')
    this.domain = domain
  }

  // ── table access ───────────────────────────────────────────────────────────

  private get adventurers(): KvTable<AdventurerId, AdventurerRecord> {
    return this.requireDomain().table('adventurers')
  }

  private get quests(): KvTable<QuestId, QuestRecord> {
    return this.requireDomain().table('quests')
  }

  private get comments(): KvTable<CommentId, CommentRecord> {
    return this.requireDomain().table('comments')
  }

  private get ledger(): KvTable<LedgerEntryId, LedgerEntryRecord> {
    return this.requireDomain().table('ledger')
  }

  private requireDomain(): Domain<typeof guildDomainSpec> {
    if (this.domain === undefined) {
      throw new Error('rpgGuild: the guild domain is not open yet')
    }
    return this.domain
  }

  /**
   * Queue one write operation behind every earlier one. Failures do not poison
   * the chain: the next operation runs regardless of how this one settled.
   */
  private serialize<T>(operation: () => Promise<T>): Promise<T> {
    const run = this.tail.then(operation, operation)
    this.tail = run.then(() => undefined, () => undefined)
    return run
  }

  private now(): string {
    return new Date().toISOString()
  }

  // ── adventurers ────────────────────────────────────────────────────────────

  /**
   * Every enlisted adventurer, oldest first.
   *
   * Names and descriptions are absent by design — they live in each preset's
   * `preset.yml`, and a surface that shows them joins these rows against the
   * roster rather than making this service depend on preset discovery.
   * @returns one view per adventurer, with standings summed on read.
   */
  listAdventurers(): AdventurerView[] {
    return [...this.adventurers.entries()]
      .map(([id, record]) => this.viewAdventurer(id, record))
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
  }

  /**
   * Read one adventurer.
   * @param id - the adventurer's id, which is also his preset directory name.
   * @returns his view, or `undefined` when nobody by that id is enlisted.
   */
  getAdventurer(id: AdventurerId): AdventurerView | undefined {
    const record = this.adventurers.get(id)
    return record === undefined ? undefined : this.viewAdventurer(id, record)
  }

  /**
   * Enlist an adventurer.
   *
   * This writes the guild's half only. His preset directory — persona, skills,
   * MCP, and the `preset.yml` carrying his name — is the roster's to create,
   * and the caller is expected to have done that first.
   * @param id - his id, which must be usable as a preset directory name.
   * @param model - the model he runs on; required, never inherited.
   * @returns his fresh view.
   * @throws {InvalidAdventurerIdError} when the id cannot be a directory name.
   * @throws {AdventurerExistsError} when that id is already on the roster.
   */
  enlist(id: AdventurerId, model: AdventurerModel): Promise<AdventurerView> {
    if (!ADVENTURER_ID_RE.test(id)) throw new InvalidAdventurerIdError(id)
    return this.serialize(async () => {
      if (this.adventurers.get(id) !== undefined) throw new AdventurerExistsError(id)
      const record: AdventurerRecord = { model: { ...model }, createdAt: this.now() }
      await this.adventurers.put(id, record)
      return this.viewAdventurer(id, record)
    })
  }

  /**
   * Re-point an adventurer at a different model.
   *
   * Quests he is already out on keep running on whatever they started with;
   * this reaches his next assignment, exactly like editing his preset does.
   * @param id - the adventurer to re-point.
   * @param model - his new model.
   * @returns his updated view.
   * @throws {UnknownAdventurerError} when nobody by that id is enlisted.
   */
  setModel(id: AdventurerId, model: AdventurerModel): Promise<AdventurerView> {
    return this.serialize(async () => {
      if (this.adventurers.get(id) === undefined) throw new UnknownAdventurerError(id)
      const updated = await this.adventurers.update(id, current => ({ ...current, model: { ...model } }))
      return this.viewAdventurer(id, updated)
    })
  }

  /**
   * Strike an adventurer from the roster.
   *
   * Refuses while he is still out: a quest pointing at a missing adventurer
   * would be unexplainable on the board. His ledger history is left intact, so
   * the books still account for gold he was paid.
   * @param id - the adventurer to discharge.
   * @returns `true` when a record was removed, `false` when the id was unknown.
   * @throws {AdventurerBusyError} when any non-terminal quest is assigned to him.
   */
  discharge(id: AdventurerId): Promise<boolean> {
    return this.serialize(async () => {
      if (this.adventurers.get(id) === undefined) return false
      const busy = [...this.quests.entries()]
        .filter(([, quest]) => quest.adventurerId === id && !this.isTerminal(quest.status))
        .map(([questId]) => questId)
      if (busy.length > 0) throw new AdventurerBusyError(id, busy)
      return await this.adventurers.delete(id)
    })
  }

  // ── quest board ────────────────────────────────────────────────────────────

  /**
   * Every posted quest, newest first.
   * @returns one view per quest.
   */
  listQuests(): QuestView[] {
    return [...this.quests.entries()]
      .map(([id, record]) => this.viewQuest(id, record))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  }

  /**
   * Read one quest.
   * @param id - the quest id.
   * @returns its view, or `undefined` when no such quest is posted.
   */
  getQuest(id: QuestId): QuestView | undefined {
    const record = this.quests.get(id)
    return record === undefined ? undefined : this.viewQuest(id, record)
  }

  /**
   * Post a quest to the board, unassigned.
   * @param input - title, brief, bounty and the continent it is set on.
   * @returns the posted quest.
   */
  post(input: PostQuestInput): Promise<QuestView> {
    return this.serialize(async () => {
      const id = QuestId(`quest-${randomUUID()}`)
      const stamp = this.now()
      const record: QuestRecord = {
        title: input.title,
        brief: input.brief,
        bounty: input.bounty,
        workspaceId: input.workspaceId as QuestRecord['workspaceId'],
        status: 'open',
        reworkCount: 0,
        createdAt: stamp,
        updatedAt: stamp,
      }
      await this.quests.put(id, record)
      return this.viewQuest(id, record)
    })
  }

  /**
   * Name the adventurer who will take a quest.
   *
   * Legal while the quest is still `open` or already `assigned` — reassignment
   * before setting out is free. Once he has set out the composition is fixed
   * (VISION.md): changing hands means closing this quest and posting another.
   * @param questId - the quest to assign.
   * @param adventurerId - the adventurer who takes it.
   * @returns the updated quest.
   * @throws {UnknownQuestError} / {UnknownAdventurerError} for unknown ids.
   * @throws {IllegalTransitionError} once the quest has set out.
   */
  assign(questId: QuestId, adventurerId: AdventurerId): Promise<QuestView> {
    return this.serialize(async () => {
      const quest = this.requireQuest(questId)
      if (this.adventurers.get(adventurerId) === undefined) {
        throw new UnknownAdventurerError(adventurerId)
      }
      this.assertTransition(questId, quest.status, 'assigned')
      return await this.write(questId, { status: 'assigned', adventurerId })
    })
  }

  /**
   * Take a quest back off an adventurer before it sets out.
   * @param questId - the quest to release.
   * @returns the updated quest.
   * @throws {IllegalTransitionError} once the quest has set out.
   */
  unassign(questId: QuestId): Promise<QuestView> {
    return this.serialize(async () => {
      const quest = this.requireQuest(questId)
      this.assertTransition(questId, quest.status, 'open')
      const { adventurerId: _dropped, ...rest } = quest
      await this.quests.put(questId, { ...rest, status: 'open', updatedAt: this.now() })
      return this.viewQuest(questId, this.requireQuest(questId))
    })
  }

  /**
   * Record that a quest is under way on a session.
   *
   * Called by dispatch after the session exists and its first message is
   * delivered — never before, so the board never claims work that is not
   * actually running. Arriving from `review` is a rework and counts as one.
   * @param questId - the quest now running.
   * @param sessionId - the session carrying it.
   * @returns the updated quest.
   * @throws {QuestUnassignedError} when nobody is assigned to it.
   */
  markActive(questId: QuestId, sessionId: string): Promise<QuestView> {
    return this.serialize(async () => {
      const quest = this.requireQuest(questId)
      if (quest.adventurerId === undefined) throw new QuestUnassignedError(questId)
      this.assertTransition(questId, quest.status, 'active')
      const rework = quest.status === 'review'
      return await this.write(questId, {
        status: 'active',
        sessionId: sessionId as QuestRecord['sessionId'],
        ...rework ? { reworkCount: quest.reworkCount + 1 } : {},
      })
    })
  }

  /**
   * Record the adventurer's claim that he is done. This opens review; it
   * settles nothing and pays nothing.
   * @param questId - the quest being handed in.
   * @returns the updated quest.
   */
  markDelivered(questId: QuestId): Promise<QuestView> {
    return this.serialize(async () => {
      const quest = this.requireQuest(questId)
      this.assertTransition(questId, quest.status, 'review')
      return await this.write(questId, { status: 'review' })
    })
  }

  // ── review ─────────────────────────────────────────────────────────────────

  /**
   * Record one review comment.
   *
   * Recording only: a `rework` comment does not itself move the quest or reach
   * the adventurer. Dispatch records first, then delivers, then calls
   * {@link markActive} — so the comment is durable before anything is sent, and
   * a delivery that fails leaves the quest in review with the text preserved
   * for a retry rather than claiming work that never resumed.
   * @param questId - the quest under review.
   * @param kind - `note` to archive, `rework` for text destined to be sent back.
   * @param body - the comment text.
   * @returns the recorded comment.
   */
  addComment(questId: QuestId, kind: CommentKind, body: string): Promise<CommentView> {
    return this.serialize(async () => {
      this.requireQuest(questId)
      const id = CommentId(`comment-${randomUUID()}`)
      const record: CommentRecord = { questId, kind, body, createdAt: this.now() }
      await this.comments.put(id, record)
      return { id, ...record }
    })
  }

  /**
   * The review thread of one quest, oldest first.
   * @param questId - the quest whose thread to read.
   * @returns its comments in the order they were written.
   */
  listComments(questId: QuestId): CommentView[] {
    return [...this.comments.entries()]
      .filter(([, record]) => record.questId === questId)
      .map(([id, record]) => ({ id, ...record }))
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
  }

  /**
   * Accept a delivery and pay the bounty.
   *
   * The two writes are ordered so a crash between them cannot create gold: the
   * payout lands first under an id derived from the quest, so repeating the
   * call overwrites that same entry instead of minting a second one, and only
   * then does the quest close. An interrupted settlement therefore heals by
   * being retried.
   * @param questId - the quest to accept.
   * @returns the settled quest.
   * @throws {IllegalTransitionError} unless the quest is in review.
   */
  accept(questId: QuestId): Promise<QuestView> {
    return this.serialize(async () => {
      const quest = this.requireQuest(questId)
      this.assertTransition(questId, quest.status, 'done')
      if (quest.adventurerId === undefined) throw new QuestUnassignedError(questId)
      const entry: LedgerEntryRecord = {
        adventurerId: quest.adventurerId,
        questId,
        amount: quest.bounty,
        ...quest.sessionId === undefined ? {} : { sessionId: quest.sessionId },
        createdAt: this.now(),
      }
      await this.ledger.put(payoutIdFor(questId), entry)
      return await this.write(questId, { status: 'done', settledAt: this.now() })
    })
  }

  /**
   * Judge a quest failed. Nothing is paid and no ledger entry is written; the
   * quest stays on the books as a loss.
   * @param questId - the quest to fail.
   * @returns the settled quest.
   */
  fail(questId: QuestId): Promise<QuestView> {
    return this.serialize(async () => {
      const quest = this.requireQuest(questId)
      this.assertTransition(questId, quest.status, 'failed')
      return await this.write(questId, { status: 'failed', settledAt: this.now() })
    })
  }

  // ── ledger ─────────────────────────────────────────────────────────────────

  /**
   * Ledger entries, newest first.
   * @param adventurerId - restrict to one adventurer's entries when given.
   * @returns the matching entries.
   */
  listLedger(adventurerId?: AdventurerId): LedgerEntryView[] {
    return [...this.ledger.entries()]
      .filter(([, entry]) => adventurerId === undefined || entry.adventurerId === adventurerId)
      .map(([id, entry]) => ({ id, ...entry }))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  }

  // ── internals ──────────────────────────────────────────────────────────────

  private isTerminal(status: QuestStatus): boolean {
    return TERMINAL_QUEST_STATUSES.includes(status)
  }

  private requireQuest(questId: QuestId): QuestRecord {
    const quest = this.quests.get(questId)
    if (quest === undefined) throw new UnknownQuestError(questId)
    return quest
  }

  private assertTransition(questId: QuestId, from: QuestStatus, to: QuestStatus): void {
    if (!LEGAL_TRANSITIONS[from].includes(to)) {
      throw new IllegalTransitionError(questId, from, to)
    }
  }

  /** Apply a partial change to a quest, stamping `updatedAt`. */
  private async write(questId: QuestId, change: Partial<QuestRecord>): Promise<QuestView> {
    const updated = await this.quests.update(questId, current => ({
      ...current,
      ...change,
      updatedAt: this.now(),
    }))
    return this.viewQuest(questId, updated)
  }

  private viewQuest(id: QuestId, record: QuestRecord): QuestView {
    return { id, ...record }
  }

  /**
   * Project one adventurer with his standings summed from the authoritative
   * tables. Gold comes from the ledger, the win/loss/busy counts from the
   * board — never from a stored total that could disagree with them.
   *
   * Both sums start at his `createdAt`. An id is a preset directory name, so
   * it can be reused: discharge somebody and recruit a new adventurer under
   * the same name, and without this cutoff the newcomer would inherit his
   * predecessor's fortune and record. The ledger still keeps every entry —
   * the books stay whole, only the person is new.
   *
   * A discharge is refused while any quest of his is unsettled, so the cutoff
   * can never hide live work from the surface that has to act on it.
   */
  private viewAdventurer(id: AdventurerId, record: AdventurerRecord): AdventurerView {
    const since = record.createdAt
    let gold = 0
    for (const [, entry] of this.ledger.entries()) {
      if (entry.adventurerId === id && entry.createdAt >= since) gold += entry.amount
    }
    let completed = 0
    let failed = 0
    let inProgress = 0
    for (const [, quest] of this.quests.entries()) {
      if (quest.adventurerId !== id || quest.createdAt < since) continue
      if (quest.status === 'done') completed += 1
      else if (quest.status === 'failed') failed += 1
      else inProgress += 1
    }
    return { id, model: record.model, gold, completed, failed, inProgress, createdAt: record.createdAt }
  }
}

export default GuildService
