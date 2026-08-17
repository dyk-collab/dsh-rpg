/**
 * The guild's re-skin of the whole application.
 *
 * dsh draws every surface it ships — chat, settings, menus, code blocks — from
 * one alias-token layer. Overriding that layer therefore restyles the entire
 * app without touching a single component of it, which is the only way to make
 * "the whole UI is RPG" a change of ~80 values rather than a fork of the client.
 *
 * Both palettes are supplied because the override stacks over whichever theme
 * is active: `light` is aged parchment under lamplight, `dark` is a guild hall
 * after dusk. Fixing ink and ground together in each is what keeps every dsh
 * surface legible — a half-override would leave dsh's text on our paper.
 *
 * @module dsh-rpg-client/client/theme
 */

/** One token's value in each palette. */
type Modes = { light: string; dark: string }

/** Parchment-and-oak values for every alias dsh's own surfaces read. */
export const GUILD_TOKENS: Record<string, Modes> = {
  // ── grounds ──
  'bg-layer-1': { light: '#f2e8d2', dark: '#221a12' },
  'bg-layer-2': { light: '#e6d9bd', dark: '#2c2218' },
  'bg-mask-1': { light: 'rgba(40,30,18,.44)', dark: 'rgba(10,7,4,.62)' },

  // ── rules ──
  'border-l1': { light: 'rgba(122,94,44,.24)', dark: 'rgba(201,162,39,.20)' },
  'border-l2': { light: 'rgba(122,94,44,.40)', dark: 'rgba(201,162,39,.32)' },
  'border-l4': { light: 'rgba(122,94,44,.58)', dark: 'rgba(201,162,39,.46)' },
  'border-inverted': { light: 'rgba(242,232,210,.5)', dark: 'rgba(34,26,18,.5)' },

  // ── ink ──
  'label-primary': { light: '#2c2115', dark: '#ecdfc2' },
  'label-secondary': { light: '#5c4a30', dark: '#c6b48d' },
  'label-tertiary': { light: '#8a7454', dark: '#9c8a66' },
  'label-dimmed': { light: '#a8977a', dark: '#7d6d50' },
  'label-primary-foreground': { light: '#faf4e6', dark: '#221a12' },
  'label-primary-inverted': { light: '#f2e8d2', dark: '#2c2115' },

  // ── brass, the guild's accent ──
  'brand-primary': { light: '#9a7414', dark: '#d9b23a' },
  'button-primary-fill': { light: '#8c2f26', dark: '#a03a2e' },
  'button-primary-hover': { light: '#7a281f', dark: '#b8452f' },
  'button-contrast-fill': { light: '#2c2115', dark: '#ecdfc2' },
  'button-ghost-active-fill': { light: 'rgba(154,116,20,.16)', dark: 'rgba(217,178,58,.18)' },
  'button-ghost-active-border': { light: 'rgba(154,116,20,.48)', dark: 'rgba(217,178,58,.44)' },
  'button-tool-bar-fill': { light: 'rgba(122,94,44,.10)', dark: 'rgba(201,162,39,.10)' },
  'button-tool-bar-hover': { light: 'rgba(122,94,44,.20)', dark: 'rgba(201,162,39,.20)' },

  // ── touch ──
  'interactive-bg-hover': { light: 'rgba(154,116,20,.13)', dark: 'rgba(217,178,58,.13)' },
  'interactive-bg-active': { light: 'rgba(154,116,20,.22)', dark: 'rgba(217,178,58,.22)' },
  'interactive-bg-hover-danger': { light: 'rgba(140,47,38,.16)', dark: 'rgba(184,69,47,.20)' },

  // ── states, kept in the guild's own register ──
  'state-success-primary': { light: '#4a6b38', dark: '#7fa05c' },
  'state-error-primary': { light: '#8c2f26', dark: '#d4705f' },
  'state-warn-primary': { light: '#9a7414', dark: '#d9b23a' },
  'state-warn-label': { light: '#6b5010', dark: '#e6c96a' },
  'state-business-primary': { light: '#3f5d72', dark: '#7ea3bd' },

  // ── surfaces dsh renders inside conversations ──
  'markdown-code-block': { light: '#e2d4b4', dark: '#1b140d' },
  'markdown-code-block-banner': { light: '#d8c8a4', dark: '#261d13' },
  'tooltip-bg': { light: '#2c2115', dark: '#0f0b06' },
  'scrollbar-bg-l2': { light: 'rgba(122,94,44,.26)', dark: 'rgba(201,162,39,.22)' },
  'scrollbar-hover-l2': { light: 'rgba(122,94,44,.46)', dark: 'rgba(201,162,39,.40)' },
}

/** The display face the guild sets its headings in. */
export const DISPLAY =
  '"Iowan Old Style", "Palatino Linotype", Palatino, Georgia, "Songti SC", "Noto Serif CJK SC", serif'
