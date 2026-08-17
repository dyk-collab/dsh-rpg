/**
 * Guild refusals. Every one of these is a case the board must be able to show
 * with a reason — the guild fails loud rather than skipping a row (VISION.md,
 * principle 5).
 *
 * @module dsh-rpg-core/errors
 */

import type { AdventurerId, QuestId, QuestStatus } from './types.ts'

/** Base of every refusal this service raises. */
export class GuildError extends Error {
  constructor(message: string) {
    super(message)
    this.name = new.target.name
  }
}

/** An adventurer id that no guild record claims. */
export class UnknownAdventurerError extends GuildError {
  constructor(readonly adventurerId: AdventurerId) {
    super(`no adventurer "${adventurerId}" is enlisted`)
  }
}

/** An id that cannot become a preset directory name. */
export class InvalidAdventurerIdError extends GuildError {
  constructor(readonly adventurerId: string) {
    super(
      `"${adventurerId}" is not a usable adventurer id: it becomes a preset directory name, `
      + 'so it must match [a-z0-9][a-z0-9-]*',
    )
  }
}

/** Enlisting over a name already on the roster. */
export class AdventurerExistsError extends GuildError {
  constructor(readonly adventurerId: AdventurerId) {
    super(`adventurer "${adventurerId}" is already enlisted`)
  }
}

/** A quest id that no record claims. */
export class UnknownQuestError extends GuildError {
  constructor(readonly questId: QuestId) {
    super(`no quest "${questId}" is posted`)
  }
}

/**
 * A transition the board does not allow from where the quest stands.
 * Carries both ends so a surface can explain the refusal rather than just
 * reporting that something went wrong.
 */
export class IllegalTransitionError extends GuildError {
  constructor(
    readonly questId: QuestId,
    readonly from: QuestStatus,
    readonly to: QuestStatus,
  ) {
    super(`quest "${questId}" cannot move from ${from} to ${to}`)
  }
}

/** Setting out, delivering or reworking a quest that has nobody on it. */
export class QuestUnassignedError extends GuildError {
  constructor(readonly questId: QuestId) {
    super(`quest "${questId}" has no adventurer assigned`)
  }
}

/** Discharging an adventurer who is still out on a quest. */
export class AdventurerBusyError extends GuildError {
  constructor(readonly adventurerId: AdventurerId, readonly questIds: readonly QuestId[]) {
    super(
      `adventurer "${adventurerId}" is still out on ${questIds.length} quest(s): `
      + `${questIds.join(', ')}`,
    )
  }
}
