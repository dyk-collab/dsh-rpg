/**
 * Guild vocabulary: branded ids and the shapes every other package speaks.
 *
 * The line this module holds: NOTHING here reaches the model. An adventurer's
 * display name and description live in his preset's `preset.yml`, his persona,
 * skills and MCP live in his `agent.cordis.yml`, and both are owned by dsh.
 * What lives here is what dsh does not know: who is assigned to what, what it
 * pays, and how it went.
 *
 * @module dsh-rpg-core/types
 */

/** Compile-time-only nominal typing; branding has no runtime representation. */
declare const brand: unique symbol

/** A string carrying a compile-time tag. */
export type Branded<T extends string> = string & { readonly [brand]: T }

/**
 * Identifies one adventurer. This IS his agent-preset directory name, so the
 * two never drift: the preset owns his persona, skills and MCP, and this
 * record owns his model, purse and record of service.
 *
 * Constrained by dsh's own preset id rule (`[a-z0-9][a-z0-9-]*`) because it
 * becomes a directory name.
 */
export type AdventurerId = Branded<'AdventurerId'>

/** Brand a string as an {@link AdventurerId}. */
export function AdventurerId(id: string): AdventurerId {
  return id as AdventurerId
}

/** dsh's preset id rule, restated here because an adventurer id becomes a directory name. */
export const ADVENTURER_ID_RE = /^[a-z0-9][a-z0-9-]*$/

/** Identifies one posted quest. A generated uuid — never the title, which is editable. */
export type QuestId = Branded<'QuestId'>

/** Brand a string as a {@link QuestId}. */
export function QuestId(id: string): QuestId {
  return id as QuestId
}

/** Identifies one review comment. */
export type CommentId = Branded<'CommentId'>

/** Brand a string as a {@link CommentId}. */
export function CommentId(id: string): CommentId {
  return id as CommentId
}

/** Identifies one ledger entry. */
export type LedgerEntryId = Branded<'LedgerEntryId'>

/** Brand a string as a {@link LedgerEntryId}. */
export function LedgerEntryId(id: string): LedgerEntryId {
  return id as LedgerEntryId
}

/**
 * Where a quest stands.
 *
 * - `open` — posted, nobody assigned.
 * - `assigned` — an adventurer is named, but no session exists yet.
 * - `active` — a session is running (or resumed after a rework).
 * - `review` — he claims delivery; awaiting YOUR verdict. The agent is released here.
 * - `done` — accepted; bounty paid.
 * - `failed` — judged failed; nothing paid.
 *
 * `done` and `failed` are terminal. Everything else can still move.
 */
export type QuestStatus = 'open' | 'assigned' | 'active' | 'review' | 'done' | 'failed'

/** Quest states from which no further transition is legal. */
export const TERMINAL_QUEST_STATUSES: readonly QuestStatus[] = ['done', 'failed']

/**
 * What a review comment does when you save it.
 *
 * - `note` — archived only. Never reaches the model, in any form.
 * - `rework` — sent back: the session resumes and this text arrives as an
 *   ordinary user message. The quest returns to `active`.
 *
 * The distinction is the whole point of the review surface, so it is a stored
 * fact rather than a UI mode.
 */
export type CommentKind = 'note' | 'rework'

/**
 * Which model an adventurer runs on. Mirrors dsh's `ModelSelection` field for
 * field, deliberately re-declared rather than imported: this is durable data
 * we own, and it must survive a change in dsh's live type.
 *
 * Required, never inherited from the deployment default — see VISION.md. An
 * adventurer whose provider has gone away becomes unassignable and says so,
 * rather than silently falling back to somebody else's model.
 */
export interface AdventurerModel {
  /** Registered provider route. */
  readonly provider: string
  /** Provider-owned model id. */
  readonly model: string
  /**
   * Adapter-owned reasoning effort; absent means the provider default.
   *
   * Spelled `| undefined` to interoperate with the zod-inferred record shape
   * under `exactOptionalPropertyTypes`, as are the optional fields below.
   */
  readonly reasoningEffort?: string | undefined
}

/**
 * One adventurer as consumers see him: his stored record plus the standings
 * summed from the ledger and the quest board.
 *
 * His name and description are NOT here. They live in his `preset.yml`, and a
 * surface that shows them reads them from the roster — which keeps this
 * service free of any dependency on preset discovery.
 */
export interface AdventurerView {
  readonly id: AdventurerId
  readonly model: AdventurerModel
  /** Summed from the ledger. */
  readonly gold: number
  /** Quests of his that reached `done`. */
  readonly completed: number
  /** Quests of his that reached `failed`. */
  readonly failed: number
  /** Quests of his that are neither terminal nor unassigned — he is busy on these. */
  readonly inProgress: number
  readonly createdAt: string
}

/** One posted quest as consumers see it: its stored record plus its id. */
export interface QuestView {
  readonly id: QuestId
  readonly title: string
  readonly brief: string
  readonly bounty: number
  readonly workspaceId: string
  readonly status: QuestStatus
  readonly adventurerId?: AdventurerId | undefined
  readonly sessionId?: string | undefined
  readonly reworkCount: number
  readonly createdAt: string
  readonly updatedAt: string
  readonly settledAt?: string | undefined
}

/** One review comment as consumers see it. */
export interface CommentView {
  readonly id: CommentId
  readonly questId: QuestId
  readonly kind: CommentKind
  readonly body: string
  readonly createdAt: string
}

/** One ledger entry as consumers see it. */
export interface LedgerEntryView {
  readonly id: LedgerEntryId
  readonly adventurerId: AdventurerId
  readonly questId: QuestId
  readonly amount: number
  readonly sessionId?: string | undefined
  readonly createdAt: string
}

/** What posting a quest requires. */
export interface PostQuestInput {
  readonly title: string
  readonly brief: string
  readonly bounty: number
  /** The continent this quest is set on; its path becomes the session cwd. */
  readonly workspaceId: string
}
