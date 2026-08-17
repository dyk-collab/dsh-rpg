/**
 * Dispatch refusals. Each one is a state the board must be able to explain
 * rather than a generic failure.
 *
 * @module dsh-rpg-dispatch/errors
 */

import type { AdventurerId, QuestId } from 'dsh-rpg-core'

/** Base of every refusal dispatch raises. */
export class DispatchError extends Error {
  constructor(message: string) {
    super(message)
    this.name = new.target.name
  }
}

/** The continent a quest names is no longer a registered workspace. */
export class UnknownContinentError extends DispatchError {
  constructor(readonly questId: QuestId, readonly workspaceId: string) {
    super(`quest "${questId}" is set on continent "${workspaceId}", which is no longer registered`)
  }
}

/** The continent's directory has gone missing under it. */
export class ContinentMissingError extends DispatchError {
  constructor(readonly workspaceId: string, readonly path: string) {
    super(`continent "${workspaceId}" points at "${path}", which is not currently a directory`)
  }
}

/**
 * A quest needs its session to send feedback back, and it has none. Reaching
 * this means the board recorded a review for a quest that never set out.
 */
export class QuestHasNoSessionError extends DispatchError {
  constructor(readonly questId: QuestId) {
    super(`quest "${questId}" has no session to resume — it never set out`)
  }
}

/**
 * The adventurer names a preset the roster cannot compose (missing, or broken
 * in a way dsh reports). He stays unassignable until his preset is fixed,
 * rather than quietly running as somebody else.
 */
export class AdventurerNotComposableError extends DispatchError {
  constructor(readonly adventurerId: AdventurerId, readonly reason: string) {
    super(`adventurer "${adventurerId}" cannot be composed: ${reason}`)
  }
}
