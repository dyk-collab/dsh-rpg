/**
 * Node half of the guild hall.
 *
 * It registers nothing. Its only job is to exist as a composition row so the
 * client-module scan sees this package's `dsh.client` declaration and serves
 * its browser bundle — the scan walks loader entries, so a package with no row
 * is invisible no matter what its manifest says.
 *
 * Everything the panel needs from the host arrives over `dsh-rpg-api`.
 *
 * @module dsh-rpg-client
 */

export const name = 'rpg-client'

export function apply(): void {
  // Intentionally empty; see the module note.
}
