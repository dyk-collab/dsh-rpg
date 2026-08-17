/**
 * What a form can say about an adventurer.
 *
 * These shapes are the roster's whole vocabulary. Anything not expressible
 * here is not expressible through the guild — it belongs in the preset file,
 * edited by hand, and the roster then steps aside (see `assembly.ts`).
 *
 * @module dsh-rpg-roster/types
 */

import type { AdventurerModel } from 'dsh-rpg-core'

/** One skill carried in the adventurer's own preset directory. */
export interface SkillInput {
  /** Directory name under `skills/`; also how the catalog lists it. */
  readonly name: string
  /** Complete `SKILL.md` content, frontmatter included. */
  readonly content: string
}

/** An MCP server reached over stdio. */
export interface StdioMcpInput {
  readonly transport: 'stdio'
  /** Namespace for this server's tool names; `[A-Za-z0-9_-]{1,32}`. */
  readonly serverName: string
  readonly command: string
  readonly args?: readonly string[]
  readonly env?: Readonly<Record<string, string>>
  readonly cwd?: string
}

/** An MCP server reached over streamable HTTP. */
export interface HttpMcpInput {
  readonly transport: 'streamable-http'
  readonly serverName: string
  readonly url: string
  readonly headers?: Readonly<Record<string, string>>
}

/** One MCP server the adventurer can reach. */
export type McpInput = StdioMcpInput | HttpMcpInput

/**
 * Everything a form supplies to create or reconfigure an adventurer.
 *
 * `name` and `description` are display text and land in `preset.yml`, which
 * dsh treats as display-only — they cannot reach the model. `persona` is the
 * opposite: it becomes his system-prompt section. `model` is required.
 */
export interface AdventurerInput {
  /** Display name, e.g. 铁匠老张. Never reaches the model. */
  readonly name: string
  /** Display blurb for the roster. Never reaches the model. */
  readonly description?: string
  /** His persona instruction. This DOES reach the model. */
  readonly persona: string
  /** Which model he runs on. Required, never inherited. */
  readonly model: AdventurerModel
  /** Skills carried in his own preset directory. */
  readonly skills?: readonly SkillInput[]
  /** MCP servers he can reach. */
  readonly mcpServers?: readonly McpInput[]
}

/**
 * One adventurer as the roster presents him: the guild's record joined with
 * the display text read back from his preset.
 */
export interface AdventurerProfile {
  readonly id: string
  /** From `preset.yml`; falls back to the id when unreadable. */
  readonly name: string
  readonly description?: string | undefined
  readonly model: AdventurerModel
  readonly gold: number
  readonly completed: number
  readonly failed: number
  readonly inProgress: number
  readonly createdAt: string
  /**
   * Why he cannot currently be sent out, when that is the case: a broken or
   * missing preset. A surface shows this row with its reason rather than
   * hiding him — a hidden adventurer still holds his id and leaves nothing to
   * act on.
   */
  readonly unusable?: string | undefined
  /**
   * True when his assembly file is no longer roster-generated, because
   * somebody took it over by hand. The form must not overwrite it.
   */
  readonly handEdited: boolean
  /**
   * Set when his composition was edited but the old one could not be reclaimed
   * — he was mid-quest, or somebody had a live session on him. Until the
   * process restarts, sending him out again fails on an MCP `serverName`
   * still held by the superseded mount.
   *
   * A surface shows this as "his changes take effect after a restart" rather
   * than letting the next dispatch die with a name collision.
   */
  readonly pendingRestart?: string | undefined
}
