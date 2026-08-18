/**
 * The re-dressing of surfaces dsh draws ITSELF — the pieces of chrome the
 * token layer cannot reach because they are not colours: the workspace
 * browser's folder glyph, and the conversation's backdrop.
 *
 * This is the one place the plugin couples to dsh's client MARKUP rather than
 * to a documented seam, so the coupling is kept as loose as the DOM allows:
 *
 *  - CSS-module classes are matched by their LOCAL name (`[class*="_folder"]`),
 *    which survives hash churn across builds — the hash prefix changes, the
 *    authored suffix does not. Every such selector is additionally scoped
 *    under `.rpg-worlds`, the marker GuildSidebar puts on the browser's
 *    wrapper, so a same-named local elsewhere in the app cannot be hit.
 *  - The conversation root is found by its own semantic markers
 *    (`[data-phase]` + a `[data-conversation-scroll]` descendant), not by
 *    class at all.
 *
 * Everything here degrades soft: if dsh renames a local, the folder keeps its
 * shipped glyph and the chat keeps its stone ground — worse-dressed, never
 * broken. That is the right failure mode for cosmetics (§7 is about rows a
 * user must act on; nobody acts on an icon). RE-CHECK THESE SELECTORS WHEN
 * UPGRADING DSH, same as `livePresetMounts()`.
 *
 * @module dsh-rpg-client/client/chrome
 */

import { BRUSH } from './theme.ts'

/**
 * A hand-drawn tri-fold map, as a CSS mask. Painted with `background-color:
 * currentColor` through the mask, so it follows whatever ink the row's state
 * gives the glyph (rest, hover, active) exactly like the folder it replaces.
 * The fold lines and the dashed route ride lower alpha, which the mask turns
 * into a lighter tint of the same ink.
 */
const MAP_ICON = (() => {
  const svg =
    `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'>`
    + `<path d='M1.7 3.6 L5.9 2.1 L10.1 3.6 L14.3 2.1 V12.4 L10.1 13.9 L5.9 12.4 L1.7 13.9 Z'`
    + ` fill='none' stroke='black' stroke-width='1.3' stroke-linejoin='round'/>`
    + `<path d='M5.9 2.1 V12.4 M10.1 3.6 V13.9' stroke='black' stroke-width='.9' opacity='.5'/>`
    + `<path d='M3.6 9.6 C4.8 7.4 6.9 9.8 8.2 8 S11.4 5.9 12.4 5.2' fill='none'`
    + ` stroke='black' stroke-width='1' stroke-dasharray='1.7 1.5' opacity='.85'/>`
    + `</svg>`
  return `url("data:image/svg+xml,${svg.replace(/</g, '%3C').replace(/>/g, '%3E').replace(/#/g, '%23')}")`
})()

/** Where the host serves the guild's art (same route Scene reads). */
const BACKDROP = '/rpg-asset/art/hall.jpg'

/**
 * The chrome stylesheet. Kept as one authored string rather than generated:
 * every rule here is a deliberate exception, and there are few enough that
 * reading them top to bottom IS the inventory of what we override.
 */
const CHROME_CSS = `
/* ── 冒险大陆：the workspace browser, re-dressed ─────────────────────────
   The section label's TEXT is renamed by GuildSidebar's observer (CSS cannot
   read text, and in flat mode the same span says 会话, which must survive).
   Here it only gets the guild's lettering, to match the 公会 rule above it. */
.rpg-worlds [class*="_sectionLabel"] {
  font-family: ${BRUSH};
  letter-spacing: 3px;
}

/* The folder glyph becomes a map. The shipped svg is hidden, not removed —
   React still owns that node, and element surgery there would crash the row's
   own hover swap. The map is painted on the SPAN through a mask, so it hides
   with the span on hover (the chevron swap) and inks itself with currentColor
   in every row state, exactly as the folder did. */
.rpg-worlds [class*="_folder"] > svg { display: none; }
.rpg-worlds [class*="_folder"]::before {
  content: '';
  display: block;
  width: 16px;
  height: 16px;
  background-color: currentColor;
  -webkit-mask: ${MAP_ICON} center / contain no-repeat;
  mask: ${MAP_ICON} center / contain no-repeat;
}

/* ── the conversation's backdrop：a blurred painting behind the transcript ──
   The root is matched by its semantic markers, never by class. The painting
   rides ::before (blurred; inset/clip-path trade 32px of overdraw for clean
   edges — a blur sampled at the border otherwise fades to a translucent rim).
   The scrim rides ::after, so it stays crisp above the blur; both sit at
   z-index -1, under every child but over the root's own stone. The transcript
   is read through the scrim token, which carries the light/dark split. */
[data-phase]:has([data-conversation-scroll]) {
  position: relative;
  isolation: isolate;
}
[data-phase]:has([data-conversation-scroll])::before {
  content: '';
  position: absolute;
  inset: -32px;
  z-index: -1;
  background: url('${BACKDROP}') center 30% / cover no-repeat;
  filter: blur(12px) saturate(.95);
  clip-path: inset(32px);
  pointer-events: none;
}
[data-phase]:has([data-conversation-scroll])::after {
  content: '';
  position: absolute;
  inset: 0;
  z-index: -1;
  background: var(--dsw-rpg-chat-scrim);
  pointer-events: none;
}
`

/**
 * Attach the chrome stylesheet, and take it away when the plugin unloads —
 * dsh's own dress comes back the moment the guild leaves.
 */
export function installChrome(): () => void {
  const style = document.createElement('style')
  style.dataset['rpgGuild'] = 'chrome'
  style.textContent = CHROME_CSS
  document.head.appendChild(style)
  return () => { style.remove() }
}

/**
 * Rename the browser's section header from dsh's 工作区 to the guild's
 * 冒险大陆 — the one piece of copy in the column that still spoke the
 * product's language instead of the game's.
 *
 * A MutationObserver rather than CSS content-swapping, for one load-bearing
 * reason: the SAME span reads 会话 when the browser is in flat mode, and only
 * something that can read text can leave that alone. The locale seam was
 * tried first and cannot do this at all — dictionaries are exclusive per
 * (namespace, locale) and a second `register` throws (see index.ts NOTE).
 *
 * React tolerates the text-node write (data mutation, no element surgery);
 * when a re-render restores 工作区, the observer simply writes again. The
 * equality guard is what keeps that from becoming a loop.
 */
export function renameWorkspaceHeading(root: HTMLElement): () => void {
  const rename = (): void => {
    for (const span of root.querySelectorAll('[class*="_sectionLabel"]')) {
      if (span.textContent === '工作区') span.textContent = '冒险大陆'
    }
  }
  rename()
  const observer = new MutationObserver(rename)
  observer.observe(root, { subtree: true, childList: true, characterData: true })
  return () => { observer.disconnect() }
}
