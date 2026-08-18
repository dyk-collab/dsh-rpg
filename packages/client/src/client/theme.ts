/**
 * The guild's re-skin of the whole application.
 *
 * dsh draws every surface it ships — chat, composer, menus, settings, code
 * blocks — from one alias-token layer, applied by ui-layout's presenter as
 * inline CSS variables on `body`. Overriding that layer therefore restyles the
 * entire app without touching a single component of it, which is the only way
 * to make "the whole UI is RPG" a change of ~100 values rather than a fork.
 *
 * Keys MUST be the full custom-property names (`--dsw-…`): the presenter does
 * `body.style.setProperty(name, value)` verbatim, and CSSOM silently ignores a
 * name that is not a valid property. An earlier draft used bare alias names
 * ("bg-layer-1") and the whole layer was a no-op nobody saw fail.
 *
 * Coverage is deliberately exhaustive rather than minimal: the composer card
 * (`--dsw-specific-input-major`), the user bubble (`--dsw-specific-bubble`),
 * the send button (`--dsw-alias-button-info-*`) and the think-block gradients
 * all default to DeepSeek blues and whites, so any token left out keeps a
 * patch of the modern app showing through the guild's own night.
 *
 * Both palettes are supplied because the override stacks over whichever theme
 * is active: `dark` is the guild hall by candlelight — deep blue-black stone
 * under gilt — and `light` is that same hall at noon, in cool limestone and
 * antique gold. Fixing ink and ground together in each is what keeps every dsh
 * surface legible; a half-override would leave dsh's text on our stone.
 *
 * @module dsh-rpg-client/client/theme
 */

/** One token's value in each palette. */
type Modes = { light: string; dark: string }

/** Same value under both palettes (physical constants: fonts, transparent). */
const both = (value: string): Modes => ({ light: value, dark: value })

/**
 * The text face the whole app is set in. Old-style serifs with a CJK serif
 * tail — the single strongest "this is a chronicle, not a chat app" signal,
 * and safe to apply globally because the composer's three text layers all
 * inherit one stack (only the family changes; the metrics dsh aligns them by
 * are size/line-height, which stay dsh's).
 */
const SERIF =
  '"Iowan Old Style", "Palatino Linotype", Palatino, Georgia, "Songti SC", "Noto Serif CJK SC", "Source Han Serif SC", serif'

/** The display face for guild headings — same family, used with wide tracking. */
export const DISPLAY = SERIF

/**
 * The fantasy accent face for numerals and Latin ornaments (bounties, model
 * ids on cards). Luminari/Trattatello are macOS-shipped decorative faces with
 * no CJK coverage, so Chinese copy falls straight through to the serif tail —
 * the accent lands exactly on the "gamey" glyphs and nowhere near body text.
 */
export const FANTASY = `"Luminari", "Trattatello", ${SERIF}`

/**
 * The carved face: 思源宋体 Heavy (Noto Serif SC 900), vendored with the
 * plugin under the SIL OFL. Reserved for the big words that sit on METAL —
 * page plaques, the guild sign, panel titles, calls to action.
 *
 * Weight is the whole argument. A plaque sets its title in wide tracking, in
 * gold, over near-black, with a glow behind it; anything lighter than a black
 * weight dissolves there. The first attempt used 行楷 — a running-cursive hand,
 * thin by construction — and it read as a smudge. The system faces behind it
 * (魏碑, 报隶, 宋体黑) are the fallback ladder, ordered by weight rather than
 * by style, so a machine that never loads the webfont still gets something
 * that can hold a plaque instead of dropping to a body serif.
 *
 * Only weight 900 is vendored, so an element need not ask for it: with one
 * declared weight the browser maps every request onto it.
 */
export const TITLE =
  `"Luminari", "Noto Serif SC", "Weibei SC", "Baoli SC", "Songti SC Black", ${SERIF}`

/**
 * The hand a bill is WRITTEN in: 马善政毛笔楷书, a brush kai, shipped with the
 * plugin. Reserved for text that physically sits on paper — poster titles, the
 * posting writ, the bill that travels into the conversation.
 *
 * The split is a material rule, not a decorative one, and it is the whole
 * reason two faces are vendored instead of one: metal is engraved (TITLE),
 * paper is written on (HAND). A poster set in the same carved face as its own
 * brass plaque reads as printed signage rather than as something a person
 * pinned up.
 */
export const HAND = `"Trattatello", "Ma Shan Zheng", "Xingkai SC", ${SERIF}`

/**
 * The face the guild itself speaks in: 隶变, a light clerical hand. Used for
 * the chrome — nav labels, buttons, poster titles, captions — at sizes from
 * 10px up, which is exactly where the previous 楷体 fell apart: kai's stroke
 * modulation turns to mush below ~13px on a dark ground. Clerical script is
 * wider and far more even in weight, so it survives the small sizes while
 * still belonging to the same century as the plaques.
 *
 * The conversation keeps the serif — long-form model output in a period hand
 * would be pretty and unreadable.
 *
 * Palatino leads the stack and that is NOT cosmetic. A font stack resolves per
 * CHARACTER, so naming a Latin face first sends Latin and digits there and
 * leaves every CJK codepoint to fall through to 隶变 — which is the goal,
 * because 隶变 ships a SLANTED Latin. Without this the guild rail rendered
 * every session title, workspace name and timestamp in italic, and the whole
 * column read as broken rather than as old. The same trick puts a decorative
 * Latin (Luminari) in front of TITLE.
 */
export const BRUSH = `Palatino, "Libian SC", "Weibei SC", "Songti SC", ${SERIF}`

/**
 * Values for every variable dsh's own surfaces read: blue-black stone and gilt
 * by night, cool limestone and antique gold by day.
 */
export const GUILD_TOKENS: Record<string, Modes> = {
  // ── type: one family override reskins body text, markdown and the composer
  //    (all --dsw-font-* composites reference this variable). Code keeps dsh's
  //    mono stack — a serif code block would be a lie about what the text is.
  '--dsw-font-family': both(SERIF),

  // ── grounds: base = the hall's stone, layer-1 = the page, layer-3 = menus ──
  // Light values run a shade deeper than a typical light theme on purpose: the
  // guild's plates and posters must read as laid ON the ground, and an almost
  // white page leaves nothing for them to sit above.
  '--dsw-alias-bg-base': { light: '#cdcabc', dark: '#070b13' },
  '--dsw-alias-bg-layer-1': { light: '#dedbcd', dark: '#0c1220' },
  '--dsw-alias-bg-layer-2': { light: '#d3d0c1', dark: '#101828' },
  '--dsw-alias-bg-layer-3': { light: '#ebe8dc', dark: '#16223a' },
  '--dsw-alias-bg-overlay': { light: '#ebe8dc', dark: '#142034' },
  '--dsw-alias-bg-module-platform': { light: '#d6d3c4', dark: '#090e1a' },
  '--dsw-alias-bg-skeleton': { light: 'rgba(108,86,32,.12)', dark: 'rgba(217,178,58,.10)' },
  '--dsw-alias-bg-multi-select': { light: 'rgba(138,106,20,.14)', dark: 'rgba(217,178,58,.14)' },
  '--dsw-alias-bg-mask-1': { light: 'rgba(24,22,16,.46)', dark: 'rgba(0,0,0,.66)' },
  '--dsw-alias-bg-mask-2': { light: 'rgba(24,22,16,.30)', dark: 'rgba(0,0,0,.50)' },
  '--dsw-alias-bg-mask-3': { light: 'rgba(24,22,16,.18)', dark: 'rgba(0,0,0,.34)' },
  '--dsw-alias-bg-mask-photo': { light: 'rgba(16,14,10,.50)', dark: 'rgba(0,0,0,.60)' },
  '--dsw-alias-bg-mask-drop': { light: 'rgba(138,106,20,.12)', dark: 'rgba(217,178,58,.14)' },

  // ── rules: every hairline in the app is a gilt line ──
  '--dsw-alias-border-l1': { light: 'rgba(108,86,32,.24)', dark: 'rgba(201,162,60,.18)' },
  '--dsw-alias-border-l2': { light: 'rgba(108,86,32,.40)', dark: 'rgba(201,162,60,.30)' },
  '--dsw-alias-border-l2-darkmode-thin': { light: 'rgba(76,60,22,.26)', dark: 'rgba(201,162,60,.22)' },
  '--dsw-alias-border-l3': { light: 'rgba(108,86,32,.50)', dark: 'rgba(201,162,60,.42)' },
  '--dsw-alias-border-l4': { light: 'rgba(108,86,32,.60)', dark: 'rgba(201,162,60,.55)' },
  '--dsw-alias-border-inverted': { light: 'rgba(235,232,220,.5)', dark: 'rgba(12,18,32,.5)' },
  '--dsw-alias-border-inverted2': { light: 'rgba(235,232,220,.35)', dark: 'rgba(12,18,32,.35)' },

  // ── ink. Dark-mode text keeps a parchment warmth rather than going white:
  //    a cold white on blue-black reads as a dashboard, not as a hall. ──
  '--dsw-alias-label-primary': { light: '#221c12', dark: '#e8dcc0' },
  '--dsw-alias-label-primary-bluish': { light: '#2a251b', dark: '#dfd3b8' },
  '--dsw-alias-label-secondary': { light: '#524832', dark: '#bdae8e' },
  '--dsw-alias-label-tertiary': { light: '#7b7159', dark: '#8f8268' },
  '--dsw-alias-label-caption': { light: '#918872', dark: '#776c55' },
  '--dsw-alias-label-dimmed': { light: '#a79e88', dark: '#5d5442' },
  '--dsw-alias-label-primary-dimmed': { light: '#665c44', dark: '#7d7259' },
  '--dsw-alias-label-primary-foreground': { light: '#f6f3e8', dark: '#0c1220' },
  '--dsw-alias-label-primary-inverted': { light: '#dedbcd', dark: '#221c12' },

  // ── gold, the guild's accent. Dark mode gets the lamplit highlight; light
  //    mode gets antique gold, because the highlight tone vanishes on stone. ──
  '--dsw-alias-brand-primary': { light: '#8a6a14', dark: '#d9b23a' },
  '--dsw-alias-brand-primary-invert': { light: '#f6f3e8', dark: '#0c1220' },
  '--dsw-alias-brand-primary-new-colorprimary-new-color': { light: '#8a6a14', dark: '#d9b23a' },
  '--dsw-alias-brand-text': { light: '#6e5310', dark: '#e9cd7d' },

  // ── buttons. info/primary = the send circle and every affirmative: the
  //    reference's steel-blue plate under a gilt rim. Wax red is NOT the
  //    default action colour any more — it is reserved for the two acts that
  //    carry weight (the seal, and paying a bounty), which is what keeps it
  //    meaning something. ──
  '--dsw-alias-button-info-fill': { light: '#2b5183', dark: '#1e3f6e' },
  '--dsw-alias-button-info-hover': { light: '#356199', dark: '#27508a' },
  '--dsw-alias-button-primary-fill': { light: '#2b5183', dark: '#1e3f6e' },
  '--dsw-alias-button-primary-hover': { light: '#356199', dark: '#27508a' },
  '--dsw-alias-button-primary-dimmed': { light: 'rgba(43,81,131,.5)', dark: 'rgba(30,63,110,.5)' },
  '--dsw-alias-button-contrast-fill': { light: '#221c12', dark: '#e8dcc0' },
  '--dsw-alias-button-elevated-fill': { light: '#ebe8dc', dark: '#16223a' },
  '--dsw-alias-button-floating-fill': { light: '#dedbcd', dark: '#131d31' },
  '--dsw-alias-button-floating-hover': { light: '#d3d0c1', dark: '#1a2842' },
  '--dsw-alias-button-ghost-active-fill': { light: 'rgba(138,106,20,.16)', dark: 'rgba(217,178,58,.16)' },
  '--dsw-alias-button-ghost-active-border': { light: 'rgba(138,106,20,.48)', dark: 'rgba(217,178,58,.46)' },
  '--dsw-alias-button-ghost-active-hover': { light: 'rgba(138,106,20,.24)', dark: 'rgba(217,178,58,.24)' },
  '--dsw-alias-button-tool-bar-fill': { light: 'rgba(108,86,32,.10)', dark: 'rgba(217,178,58,.09)' },
  '--dsw-alias-button-tool-bar-fill-invisible': both('transparent'),
  '--dsw-alias-button-tool-bar-hover': { light: 'rgba(108,86,32,.20)', dark: 'rgba(217,178,58,.18)' },

  // ── touch ──
  '--dsw-alias-interactive-bg-hover': { light: 'rgba(138,106,20,.13)', dark: 'rgba(217,178,58,.12)' },
  '--dsw-alias-interactive-bg-active': { light: 'rgba(138,106,20,.22)', dark: 'rgba(217,178,58,.20)' },
  '--dsw-alias-interactive-bg-hover-solid': { light: '#cbc8b8', dark: '#1a2842' },
  '--dsw-alias-interactive-bg-hover-accent': { light: 'rgba(43,81,131,.14)', dark: 'rgba(110,158,204,.14)' },
  '--dsw-alias-interactive-bg-hover-danger': { light: 'rgba(140,47,38,.16)', dark: 'rgba(184,69,47,.20)' },

  // ── states, kept in the guild's own register ──
  '--dsw-alias-state-success-primary': { light: '#456b3c', dark: '#7fa863' },
  '--dsw-alias-state-success-secondary': { light: '#6d9159', dark: '#5c7f46' },
  '--dsw-alias-state-success-tertiary': { light: 'rgba(69,107,60,.16)', dark: 'rgba(127,168,99,.18)' },
  '--dsw-alias-state-error-primary': { light: '#8c2f26', dark: '#d9705f' },
  '--dsw-alias-state-error-secondary': { light: '#a3392a', dark: '#a3382c' },
  '--dsw-alias-state-warn-primary': { light: '#8a6a14', dark: '#d9b23a' },
  '--dsw-alias-state-warn-secondary': { light: '#a5811e', dark: '#b8912f' },
  '--dsw-alias-state-warn-tertiary': { light: 'rgba(138,106,20,.16)', dark: 'rgba(217,178,58,.16)' },
  '--dsw-alias-state-warn-label': { light: '#6e5310', dark: '#e9cd7d' },
  '--dsw-alias-state-business-primary': { light: '#2b5183', dark: '#6e9ecc' },
  '--dsw-alias-state-business-tertiary': { light: 'rgba(43,81,131,.14)', dark: 'rgba(110,158,204,.16)' },

  // ── the conversation's own furniture ──
  // The composer capsule and the user bubble both default to DeepSeek
  // blue-whites — the two most visible leaks if left unset.
  '--dsw-specific-input-major': { light: '#ebe8dc', dark: '#111c2f' },
  '--dsw-specific-bubble': { light: '#d6d2c0', dark: '#17233a' },
  '--dsw-specific-bubble-highlight': { light: '#c5c0a8', dark: '#1f2f4c' },
  '--dsw-specific-selector': { light: '#d3d0c1', dark: '#18243c' },
  '--dsw-specific-tip': { light: '#e5e2d4', dark: '#152034' },
  '--dsw-specific-login-input': { light: '#dedbcd', dark: '#0e1524' },
  '--dsw-specific-menu': { light: '#ebe8dc', dark: '#16223a' },

  // ── the rail: the hall's stone wall, a shade below the page ──
  '--dsw-specific-sidebar-fill': { light: '#d0cdbe', dark: '#080d17' },
  '--dsw-specific-sidebar-nav-item-hover': { light: 'rgba(108,86,32,.12)', dark: 'rgba(217,178,58,.08)' },
  '--dsw-specific-sidebar-nav-item-active': { light: 'rgba(108,86,32,.20)', dark: 'rgba(217,178,58,.14)' },
  '--dsw-specific-sidebar-nav-item-active-accent': { light: 'rgba(138,106,20,.34)', dark: 'rgba(217,178,58,.32)' },

  // ── surfaces dsh renders inside conversations ──
  '--dsw-alias-markdown-code-block': { light: '#d0cdbc', dark: '#080e1a' },
  '--dsw-alias-markdown-code-block-banner': { light: '#c4c0ae', dark: '#0e1728' },
  '--dsw-alias-markdown-inline-code': { light: '#d5d1c0', dark: '#1a2740' },
  '--dsw-alias-markdown-code-segment-selected': { light: 'rgba(138,106,20,.25)', dark: 'rgba(217,178,58,.25)' },
  '--dsw-alias-markdown-code-segment-unselected': { light: 'rgba(138,106,20,.08)', dark: 'rgba(217,178,58,.08)' },
  '--dsw-alias-markdown-citation': { light: '#2b5183', dark: '#6e9ecc' },
  '--dsw-alias-markdown-tag': { light: '#8a6a14', dark: '#d9b23a' },
  '--dsw-alias-markdown-placeholder': { light: '#918872', dark: '#776c55' },
  '--dsw-alias-toast-bg': { light: '#221c12', dark: '#060a11' },
  '--dsw-alias-tooltip-bg': { light: '#221c12', dark: '#060a11' },
  '--dsw-alias-scrollbar-bg-l1': { light: 'rgba(108,86,32,.22)', dark: 'rgba(201,162,60,.18)' },
  '--dsw-alias-scrollbar-hover-l1': { light: 'rgba(108,86,32,.40)', dark: 'rgba(201,162,60,.36)' },
  '--dsw-alias-scrollbar-bg-l2': { light: 'rgba(108,86,32,.26)', dark: 'rgba(201,162,60,.22)' },
  '--dsw-alias-scrollbar-hover-l2': { light: 'rgba(108,86,32,.46)', dark: 'rgba(201,162,60,.40)' },

  // ── depth: cool and shallow by day, near-black by night ──
  '--dsw-shadow-lv1': { light: '0 2px 4px 0 rgba(30,28,20,.12)', dark: '0 2px 4px 0 rgba(0,0,0,.46)' },
  '--dsw-shadow-lv1-blur': { light: '0 4px 12px 0 rgba(30,28,20,.06)', dark: '0 4px 12px 0 rgba(0,0,0,.34)' },
  '--dsw-shadow-lv2': {
    light: '0 4px 12px 0 rgba(30,28,20,.07), 0 2px 8px 0 rgba(30,28,20,.12)',
    dark: '0 4px 12px 0 rgba(0,0,0,.38), 0 2px 8px 0 rgba(0,0,0,.46)',
  },
  '--dsw-shadow-lv3': {
    light: '0 0 1px 0 rgba(30,28,20,.30), 0 0 4px 0 rgba(30,28,20,.06), 0 12px 32px 0 rgba(30,28,20,.22)',
    dark: '0 0 1px 0 rgba(0,0,0,.55), 0 0 4px 0 rgba(0,0,0,.25), 0 12px 32px 0 rgba(0,0,0,.62)',
  },

  // ── the think block's fade, white by default — glaring on stone ──
  '--dsw-linear-gradient-think': {
    light: 'linear-gradient(180deg, #dedbcd 20.19%, rgba(222,219,205,0) 100%)',
    dark: 'linear-gradient(180deg, #0c1220 20.19%, rgba(12,18,32,0) 100%)',
  },
  '--dsw-linear-think-select': {
    light: 'linear-gradient(180deg, #d3d0c1 20.19%, rgba(211,208,193,0) 100%)',
    dark: 'linear-gradient(180deg, #101828 20.19%, rgba(16,24,40,0) 100%)',
  },

  // ══ the guild's own materials ══════════════════════════════════════════
  //
  // These are NOT dsh variables. They ride the same seam because it accepts
  // any `--dsw-*` name, and they exist because the guild needs materials the
  // alias layer has no role for: a poster is parchment while the panel behind
  // it is stone, so both cannot come from `bg-layer-2`. Binding them here
  // rather than as literals in the components is what keeps ONE place to look
  // when the palette moves, and what gives them a light value for free.
  //
  // Read them through `C` in ./rpg.tsx; nothing should write `--dsw-rpg-*`
  // into a component directly.

  // Gilt, in three depths: the highlight that catches the lamp, the band that
  // forms a frame's body, and the shadowed cut behind it.
  '--dsw-rpg-gold': { light: '#8a6a14', dark: '#e9cd7d' },
  '--dsw-rpg-gold-dim': { light: '#a8842a', dark: '#b8912f' },
  '--dsw-rpg-gold-deep': { light: '#5c4310', dark: '#6b5018' },

  // Poster paper and the ink on it. Fixed against the page in BOTH palettes:
  // a bill is written on parchment whether the hall is lit by sun or candle,
  // and the ink pair travels with it so a poster is never dsh-coloured text
  // on our paper.
  '--dsw-rpg-parchment': { light: '#f5ead2', dark: '#dccca6' },
  '--dsw-rpg-parchment-ink': { light: '#2c2115', dark: '#2b2116' },
  '--dsw-rpg-parchment-soft': { light: '#5c4a30', dark: '#5d4a30' },

  // The guild's own plates: the detail panel, the register's sheets. A step
  // above the page ground, cool, so gilt reads as metal laid on stone.
  '--dsw-rpg-panel': { light: '#f2efe3', dark: '#152238' },
  '--dsw-rpg-panel-deep': { light: '#d8d5c6', dark: '#0b1322' },

  // The notice board's timber. Warm on purpose — it is the one brown object
  // in a blue room, which is exactly what makes the posters read as pinned to
  // something rather than floating on the page.
  '--dsw-rpg-timber': { light: '#b8a382', dark: '#2a1e12' },

  // Wax, and the steel-blue plate of a call to action. `Cta` lightens its own
  // plate on hover with a filter, so no separate lit tone is published.
  '--dsw-rpg-wax': { light: '#8c2f26', dark: '#a3382c' },
  '--dsw-rpg-cta': { light: '#2b5183', dark: '#1e3f6e' },

  // The wash laid over the hall painting behind the guild pages. It is a token
  // rather than a literal because the SAME painting has to serve both palettes:
  // by night it is nearly drowned in blue-black, by day it is bleached to a
  // faint fresco. Legibility comes first — every heading on the page is read
  // through this, so both values stay deliberately heavy.
  '--dsw-rpg-hall-scrim': {
    light: 'linear-gradient(180deg, rgba(222,219,205,.93), rgba(222,219,205,.97))',
    dark: 'linear-gradient(180deg, rgba(9,14,24,.90), rgba(7,11,19,.95))',
  },

  // The wash over the conversation's backdrop painting (see chrome.ts). A
  // touch lighter than the hall's: the image under it is already blurred to a
  // colour field, so the scrim can afford to let more of it breathe — but the
  // transcript's long-form text is read THROUGH this, so neither value drops
  // below the high .8s. Slightly heavier at the bottom, where the composer
  // and the dock cards live.
  '--dsw-rpg-chat-scrim': {
    light: 'linear-gradient(180deg, rgba(222,219,205,.78), rgba(222,219,205,.87))',
    dark: 'linear-gradient(180deg, rgba(9,14,24,.56), rgba(7,11,19,.78))',
  },
}
