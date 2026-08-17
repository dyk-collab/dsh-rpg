/**
 * The guild storage domain: four tables over one consistency unit.
 *
 * These schemas are the durable boundary. Everything the guild knows and dsh
 * does not — who is assigned to what, what it pays, how it went — is declared
 * here once, and `z.infer` gives every consumer its type without restating it.
 *
 * @module dsh-rpg-core/spec
 */

import { z } from 'zod'
import { SessionId } from '@deepseek-ai/dsh-session'
import { defineDomain, domainTable } from '@deepseek-ai/dsh-storage-domain'
import type { WorkspaceId } from '@deepseek-ai/dsh-workspace'
import type { AdventurerId, CommentId, LedgerEntryId, QuestId } from './types.ts'

/** Branded-id schemas at the durable boundary; branding has no runtime representation. */
const adventurerId = z.string().transform(value => value as AdventurerId)
const questId = z.string().transform(value => value as QuestId)
const workspaceId = z.string().transform(value => value as WorkspaceId)
const sessionId = z.string().transform(SessionId)

/** Which model an adventurer runs on; required, never inherited. */
export const adventurerModel = z.object({
  provider: z.string().min(1),
  model: z.string().min(1),
  reasoningEffort: z.string().min(1).optional(),
})

/**
 * Durable shape of one adventurer's guild record.
 *
 * Deliberately absent on two counts.
 *
 * Name, description, persona, skills and MCP live in his preset directory,
 * which dsh owns and which is the only editor for them. A second copy here
 * would be two sources of truth for one fact.
 *
 * Gold and win/loss totals are absent because they are DERIVED — the ledger
 * and the quest table are the authority, and totals are summed on read. Stored
 * totals would be a second copy that can drift from the entries that justify
 * it, and a purse that disagrees with its own ledger is worse than no purse.
 * The tables are small; the scan is cheap.
 */
export const adventurerRecord = z.object({
  model: adventurerModel,
  createdAt: z.string(),
})

/** One stored adventurer record. */
export type AdventurerRecord = z.infer<typeof adventurerRecord>

/**
 * Durable shape of one quest.
 *
 * `brief` is the ONLY field that reaches the model — it is delivered as the
 * first user message when the adventurer sets out. `title` and `bounty` are
 * board furniture and must never be folded into it.
 *
 * `sessionId` appears once the quest sets out and is never rewritten: it
 * anchors the transcript, the rework resumes, and any later cost accounting.
 */
export const questRecord = z.object({
  title: z.string(),
  brief: z.string(),
  bounty: z.number().int().nonnegative(),
  workspaceId,
  status: z.enum(['open', 'assigned', 'active', 'review', 'done', 'failed']),
  adventurerId: adventurerId.optional(),
  sessionId: sessionId.optional(),
  /** How many times this quest was sent back. Recorded, never punitive — see VISION.md. */
  reworkCount: z.number().int().nonnegative(),
  createdAt: z.string(),
  updatedAt: z.string(),
  /** ISO-8601 instant the quest reached `done` or `failed`. */
  settledAt: z.string().optional(),
})

/** One stored quest record. */
export type QuestRecord = z.infer<typeof questRecord>

/**
 * Durable shape of one review comment.
 *
 * `kind` decides where it goes and is fixed at write time: a `note` is archived
 * and never reaches the model, a `rework` is delivered back into the session.
 * A comment is never rewritten, so the thread is an honest record of the review.
 */
export const commentRecord = z.object({
  questId,
  kind: z.enum(['note', 'rework']),
  body: z.string(),
  createdAt: z.string(),
})

/** One stored review comment. */
export type CommentRecord = z.infer<typeof commentRecord>

/**
 * Durable shape of one ledger entry — the authority on gold.
 *
 * `sessionId` is carried even though v1 pays a flat bounty: it is the anchor
 * that lets real cost be folded in later as an added column rather than a
 * migration (VISION.md, growth path 3).
 */
export const ledgerEntryRecord = z.object({
  adventurerId,
  questId,
  /** Signed; v1 only ever credits, but the column does not presume that. */
  amount: z.number().int(),
  sessionId: sessionId.optional(),
  createdAt: z.string(),
})

/** One stored ledger entry. */
export type LedgerEntryRecord = z.infer<typeof ledgerEntryRecord>

/**
 * The guild domain. One unit over four tables, because they settle together:
 * accepting a delivery writes the ledger and the quest's status in one
 * operation, and a version bump must move every table at once.
 */
export const guildDomainSpec = defineDomain({
  name: 'rpg_guild',
  version: 1,
  tables: {
    adventurers: domainTable<AdventurerId, AdventurerRecord>(adventurerRecord),
    quests: domainTable<QuestId, QuestRecord>(questRecord),
    comments: domainTable<CommentId, CommentRecord>(commentRecord),
    ledger: domainTable<LedgerEntryId, LedgerEntryRecord>(ledgerEntryRecord),
  },
})
