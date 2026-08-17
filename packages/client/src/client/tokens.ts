/**
 * The design tokens this panel is allowed to use.
 *
 * Every value here is a real `--dsw-alias-*` variable published by dsh's theme
 * package. That matters more than it looks: an invented token name silently
 * falls back to whatever literal sits beside it, so the panel would ignore the
 * theme entirely and go illegible the moment somebody switches to light mode.
 * Naming them once, here, keeps that mistake from spreading through the tree.
 *
 * No fallback literals on purpose — a missing token should look wrong loudly
 * rather than quietly pin the panel to one palette.
 *
 * @module dsh-rpg-client/client/tokens
 */

/** Surfaces, borders, text and state colours, by role. */
export const T = {
  /** The panel's own surface. */
  surface: 'var(--dsw-alias-bg-layer-1)',
  /** Recessed areas inside it: list backgrounds, field wells. */
  sunken: 'var(--dsw-alias-bg-layer-2)',
  /** Hairlines between rows. */
  border: 'var(--dsw-alias-border-l1)',
  /** Stronger separators between regions. */
  borderStrong: 'var(--dsw-alias-border-l2)',
  /** Body text. */
  label: 'var(--dsw-alias-label-primary)',
  /** Supporting text. */
  labelSecondary: 'var(--dsw-alias-label-secondary)',
  /** Metadata and captions. */
  labelTertiary: 'var(--dsw-alias-label-tertiary)',
  /** Hover wash for interactive rows. */
  hover: 'var(--dsw-alias-interactive-bg-hover)',
  success: 'var(--dsw-alias-state-success-primary)',
  warn: 'var(--dsw-alias-state-warn-primary)',
  error: 'var(--dsw-alias-state-error-primary)',
  business: 'var(--dsw-alias-state-business-primary)',
} as const
