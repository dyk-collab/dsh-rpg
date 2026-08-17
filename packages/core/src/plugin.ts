/**
 * Plugin entry: the single default export a cordis loader row points at.
 *
 * Kept apart from `index.ts` so a composition row names exactly one thing —
 * the service class — rather than a barrel of types and helpers the loader
 * would have to interpret.
 *
 * @module dsh-rpg-core/plugin
 */

export { GuildService as default } from './service.ts'
