/**
 * Browser half: the guild takes the navigation column, re-skins the whole app,
 * and raises its own pages over the main area.
 *
 * Three registrations and one theme layer:
 *
 *  - `sidebar` (single) — taken outright, so the composition disables
 *    `ui-sidebar`. The child seats declared here are the ones it declared;
 *    re-declaring them is what keeps session browsing and settings alive.
 *  - `shell.overlay` (list) — the guild pages and the recruit modal. The main
 *    area is the single-occupant `conversation` seat, and taking THAT would
 *    delete the chat surface, so the pages cover it instead and clear away
 *    when a session is picked.
 *  - `theme.overrideTokens` — one alias layer restyles every surface dsh
 *    ships, which is how the whole app becomes the guild rather than just
 *    our own panels.
 *
 * @module dsh-rpg-client/client
 */

import type { ClientContext } from '@deepseek-ai/dsh-client-runtime/client'
// Type-only: pulls the SlotMap declarations for the seats used below.
import type {} from '@deepseek-ai/dsh-client-ui-layout/client'
import type {} from '@deepseek-ai/dsh-client-ui-sidebar/client'
import type {} from '@deepseek-ai/dsh-client-ui-conversation/client'
import type {} from '@deepseek-ai/dsh-client-ui-theme/client'
import { installChrome } from './chrome.ts'
import { GuildSidebar } from './GuildSidebar.tsx'
import { GuildPage } from './GuildPages.tsx'
import { QuestBanner } from './QuestBanner.tsx'
import { RecruitForm } from './RecruitForm.tsx'
import { refresh } from './store.ts'
import { GUILD_TOKENS } from './theme.ts'

export const inject = ['slots', 'workspaces', 'theme']

/**
 * Where the host mounts the guild's vendored display faces, and the stylesheet
 * that declares them. It is a <link> rather than an inlined @font-face block
 * because the file is ~200 unicode-range rules: parsing it once from a cached
 * stylesheet beats shipping it inside the JS bundle on every load.
 */
const FONT_CSS = '/rpg-asset/fonts/fonts.css'

/**
 * Attach the font stylesheet to the document, and take it away again when the
 * plugin unloads — the guild's faces should leave with the guild.
 */
function loadFonts(): () => void {
  const link = document.createElement('link')
  link.rel = 'stylesheet'
  link.href = FONT_CSS
  link.dataset['rpgGuild'] = 'fonts'
  document.head.appendChild(link)
  return () => { link.remove() }
}

export function apply(ctx: ClientContext): void {
  // Before the theme layer: the token layer names these families, and a face
  // that arrives late reflows every heading the user is already looking at.
  ctx.effect(loadFonts, 'rpg: display faces')

  // Re-skin every dsh surface. Disposed with the plugin, so unloading the
  // guild returns the app to its own palette.
  ctx.effect(() => ctx.theme.overrideTokens('dsh-rpg-client', GUILD_TOKENS), 'rpg: theme layer')

  // The chrome layer: what the tokens cannot say because it is not a colour —
  // the browser's map glyph, the conversation's blurred backdrop. See
  // ./chrome.ts for the coupling rules (and their soft failure mode).
  //
  // NOTE: renaming dsh's own "工作区" copy is NOT possible through the locale
  // seam — `register` is exclusive per (namespace, locale) and throws on a
  // second dictionary, which is what took the whole plugin down. The rename
  // is done at the DOM instead, by GuildSidebar's observer (chrome.ts).
  ctx.effect(installChrome, 'rpg: chrome layer')

  // The column shows live counts, so the board loads at boot rather than on a
  // user gesture.
  void refresh()

  // Through `slots.inject`, exactly like the overlay seats below: a bare
  // `register` runs before ui-layout has DECLARED `sidebar` and throws on an
  // undeclared slot, which fails this whole apply — taking the theme layer and
  // every other registration down with it, silently, leaving no column at all.
  ctx.slots.inject('sidebar', () => ctx.slots.register({
    name: 'sidebar',
    children: {
      'sidebar.workspaces': { kind: 'single', scope: 'root' },
      'sidebar.settings': { kind: 'single', scope: 'root' },
    },
    inject: () => ({ startSession: () => { ctx.workspaces.startSession() } }),
  }, GuildSidebar as never))

  ctx.slots.inject('shell.overlay', () => ctx.slots.register({
    name: 'shell.overlay',
    id: 'rpg-guild-page',
  }, GuildPage))

  ctx.slots.inject('shell.overlay', () => ctx.slots.register({
    name: 'shell.overlay',
    id: 'rpg-guild-form',
  }, RecruitForm))

  // A quest's own session carries its bill at the top of the transcript, so a
  // delivery is reviewed where it is read.
  ctx.slots.inject('conversation.session.header.actions', () => ctx.slots.register({
    name: 'conversation.session.header.actions',
    id: 'rpg-quest-banner',
  }, QuestBanner as never))
}
