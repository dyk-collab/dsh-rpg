/**
 * Roster refusals.
 *
 * @module dsh-rpg-roster/errors
 */

/** Base of every refusal the roster raises. */
export class RosterError extends Error {
  constructor(message: string) {
    super(message)
    this.name = new.target.name
  }
}

/**
 * The adventurer's assembly file no longer carries the generation marker, so
 * somebody took it over by hand. The form must not overwrite it.
 *
 * This is not a failure to route around — taking the file over is the
 * documented escape hatch, and honouring it is the whole point.
 */
export class HandEditedPresetError extends RosterError {
  constructor(readonly adventurerId: string, readonly path: string) {
    super(
      `adventurer "${adventurerId}" is hand-managed: ${path} no longer carries the roster's `
      + 'generation marker, so the guild will not overwrite it. Edit that file directly, or '
      + 'restore the marker as its first line to hand it back to the form.',
    )
  }
}

/** No configured preset root accepts new presets, so nobody can be recruited. */
export class RosterNotAuthorableError extends RosterError {
  constructor() {
    super(
      'no writable preset root is configured, so adventurers cannot be created. '
      + 'dsh needs a preset root with `user` trust (its default is <dshHome>/.agent-presets).',
    )
  }
}

/** The template this roster copies from is not supplied by any root. */
export class TemplateMissingError extends RosterError {
  constructor(readonly template: string) {
    super(
      `the roster copies new adventurers from preset "${template}", which no configured root `
      + 'supplies. Point the roster at a preset that exists.',
    )
  }
}
