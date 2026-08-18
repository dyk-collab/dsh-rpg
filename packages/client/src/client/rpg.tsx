/**
 * The guild's visual language: materials, gilt frames and the small physical
 * objects (nails, wax, coins) every guild surface is built from.
 *
 * Three kinds of ingredient, split by real constraints:
 *
 *  - **Materials** come from `--dsw-rpg-*` in ./theme.ts, so parchment stays
 *    parchment while the panel behind it is stone, and both still follow
 *    light/dark. Nothing here should hard-code a material colour.
 *  - **Textures** are CSS `background-image` data-URIs, which cannot read
 *    theme variables — so every texture is a low-alpha neutral that reads as
 *    grain on parchment AND as grain on blue-black stone. A texture that only
 *    works on one ground would force scheme-switching into every caller.
 *  - **Ornaments** are inline React SVG, which CAN read theme variables
 *    (`stroke="var(--…)"`), so they follow light/dark for free.
 *
 * Physical objects (the nail, the wax seal, the coin) use literal colors on
 * purpose: brass is brass in daylight and by candlelight. Their tones are
 * chosen to sit on parchment and on stone alike.
 *
 * The frame vocabulary is the load-bearing part. Every guild surface is
 * bounded by the same layered bezel — dark cut, gilt band, bright inner
 * hairline — built from stacked `inset` shadows so it costs no layout size and
 * can be spread into any element. Corner brackets and edge lozenges are added
 * separately, because only the big surfaces wear them.
 *
 * @module dsh-rpg-client/client/rpg
 */

import type { CSSProperties, ReactElement, ReactNode } from 'react'
import { BRUSH, FANTASY, TITLE } from './theme.ts'

/**
 * Colour shorthands. The first group is dsh's alias layer — shared with every
 * surface dsh draws itself, so our chrome and its chrome agree. The second is
 * the guild's own materials, which exist because the alias layer has no role
 * for "the paper a bill is written on".
 */
export const C = {
  ground: 'var(--dsw-alias-bg-layer-1)',
  raised: 'var(--dsw-alias-bg-layer-3)',
  rule: 'var(--dsw-alias-border-l1)',
  ruleStrong: 'var(--dsw-alias-border-l2)',
  ink: 'var(--dsw-alias-label-primary)',
  inkSoft: 'var(--dsw-alias-label-secondary)',
  inkFaint: 'var(--dsw-alias-label-tertiary)',
  moss: 'var(--dsw-alias-state-success-primary)',
  steel: 'var(--dsw-alias-state-business-primary)',
  hover: 'var(--dsw-alias-interactive-bg-hover)',

  hallScrim: 'var(--dsw-rpg-hall-scrim)',
  gold: 'var(--dsw-rpg-gold)',
  goldDim: 'var(--dsw-rpg-gold-dim)',
  goldDeep: 'var(--dsw-rpg-gold-deep)',
  paper: 'var(--dsw-rpg-parchment)',
  paperInk: 'var(--dsw-rpg-parchment-ink)',
  paperSoft: 'var(--dsw-rpg-parchment-soft)',
  panel: 'var(--dsw-rpg-panel)',
  panelDeep: 'var(--dsw-rpg-panel-deep)',
  timber: 'var(--dsw-rpg-timber)',
  wax: 'var(--dsw-rpg-wax)',
  cta: 'var(--dsw-rpg-cta)',
} as const

/** One stable 32-bit hash per id — the seed behind every "no two alike, but
 * always the same" decision here (tilt, stains, sigils). */
export function hashOf(id: string): number {
  let h = 0
  for (let i = 0; i < id.length; i++) h = (h * 33 + id.charCodeAt(i)) | 0
  return Math.abs(h)
}

// ── textures ───────────────────────────────────────────────────────────────

/**
 * Sepia fiber, tiled. Alpha .13 — an earlier .06 was invisible and the bills
 * read as flat beige boxes, which is the single thing that made them look
 * like `<div>`s instead of paper. Paper grain has to be SEEN.
 */
export const PARCHMENT_GRAIN =
  `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='260' height='260'%3E%3Cfilter id='p'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.75' numOctaves='3' stitchTiles='stitch'/%3E%3CfeColorMatrix values='0 0 0 0 0.32 0 0 0 0 0.23 0 0 0 0 0.10 0 0 0 0.13 0'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23p)'/%3E%3C/svg%3E")`

/**
 * Large-scale cloudiness: the thickness variation of a hand-pulled sheet, the
 * thing that makes light fall unevenly across real paper. Low frequency on
 * purpose — this is what the fine fiber sits ON, and without it the grain
 * reads as television static rather than as a material.
 */
export const PAPER_MOTTLE =
  `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='420' height='420'%3E%3Cfilter id='m'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.014' numOctaves='4' stitchTiles='stitch'/%3E%3CfeColorMatrix values='0 0 0 0 0.36 0 0 0 0 0.26 0 0 0 0 0.11 0 0 0 0.11 0'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23m)'/%3E%3C/svg%3E")`

/**
 * Blotching at a middle scale — the patchy translucency of a skin, between the
 * broad mottle and the fine fibre.
 *
 * There are deliberately NO laid lines here. Laid and chain lines belong to
 * pulled paper; parchment is a hide, and a draft that ruled them across these
 * bills turned every one into a page from a lined notebook. Three octaves of
 * noise at three scales is the whole recipe.
 */
export const PAPER_BLOTCH =
  `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='300' height='300'%3E%3Cfilter id='b'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.09' numOctaves='3' stitchTiles='stitch'/%3E%3CfeColorMatrix values='0 0 0 0 0.34 0 0 0 0 0.24 0 0 0 0 0.10 0 0 0 0.09 0'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23b)'/%3E%3C/svg%3E")`

/**
 * Fine isotropic surface noise for large panels (the rail, the board face).
 * Deliberately near-invisible (alpha .045): panels that carry TEXT must stay
 * quiet — an earlier streaked "wood grain" at .10 read as smudges cutting
 * through every label. Atmosphere belongs to light gradients and ornament,
 * not to texture contrast.
 */
export const FINE_GRAIN =
  `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='240' height='240'%3E%3Cfilter id='f'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='2' stitchTiles='stitch'/%3E%3CfeColorMatrix values='0 0 0 0 0.55 0 0 0 0 0.48 0 0 0 0 0.30 0 0 0 0.045 0'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23f)'/%3E%3C/svg%3E")`

/** Darkening toward the page edges — the hall falling away from the lamp. */
export const VIGNETTE =
  'radial-gradient(ellipse at 50% 38%, transparent 52%, rgba(0,0,0,.34) 100%)'

/**
 * Deckled-paper drop. Neutral-dark rather than warm: on blue-black stone a
 * brown shadow simply disappears, and the posters lose their lift.
 */
export const PAPER_SHADOW = '0 1px 3px rgba(0,0,0,.34), 0 7px 18px rgba(0,0,0,.26)'

/** A stable tiny tilt per id, so pinned bills sit a little unsquare — and the
 * same bill always hangs at the same angle across re-renders. */
export function tilt(id: string): string {
  return `rotate(${((hashOf(id) % 13) - 6) / 10}deg)`
}

/**
 * Everything that happens to one sheet of paper, stacked. Layered front-to-
 * back: the curling rim shades over the tea-marks, the marks sit over the
 * blotching, and three scales of noise run underneath it all.
 *
 * Every stain's position comes from the id's hash, so a bill keeps its own
 * marks forever and no two age alike — which is what stops a wall of them from
 * reading as one card stamped out twenty times.
 */
export function agedPaper(id: string): string {
  const h = hashOf(id)
  const x1 = 12 + (h % 60)
  const y1 = 8 + ((h >> 3) % 50)
  const x2 = 30 + ((h >> 6) % 55)
  const y2 = 40 + ((h >> 9) % 50)
  const x3 = 5 + ((h >> 12) % 80)
  // No fold line. Earlier drafts creased every sheet; at poster size the ridge
  // read as a seam or a lens flare down the bill rather than as folded paper,
  // and the sheet is more convincing flat.
  return [
    // Edge curl: all four rims darken as the sheet lifts off the board.
    'linear-gradient(90deg, rgba(74,50,16,.22), transparent 7%, transparent 93%, rgba(74,50,16,.22))',
    'linear-gradient(180deg, rgba(74,50,16,.18), transparent 6%, transparent 94%, rgba(74,50,16,.24))',
    // Tea and damp.
    `radial-gradient(72px 54px at ${x1}% ${y1}%, rgba(126,88,32,.17), transparent 70%)`,
    `radial-gradient(96px 72px at ${x2}% ${y2}%, rgba(98,68,22,.13), transparent 72%)`,
    `radial-gradient(40px 30px at ${x3}% 96%, rgba(112,78,28,.14), transparent 74%)`,
    PAPER_BLOTCH,
    PAPER_MOTTLE,
    PARCHMENT_GRAIN,
  ].join(', ')
}

/**
 * A deckled edge for one sheet, as a CSS mask.
 *
 * The mask is a plain rectangle pushed around by a turbulence displacement
 * map, which is what a torn edge actually is: a straight cut plus noise. It
 * replaced a sawtooth SVG along the bottom rim — 50 identical triangles read
 * as pinking shears, and a bill cut with pinking shears is not a bill.
 *
 * The host element must NOT rely on `box-shadow`: a mask clips it. Put the
 * drop shadow on a wrapper via `filter: drop-shadow()`, which follows the
 * torn silhouette instead of the box.
 */
export function deckle(id: string): string {
  const seed = hashOf(id) % 9973
  const svg =
    `<svg xmlns='http://www.w3.org/2000/svg' width='300' height='400'>`
    + `<filter id='d' x='-6%' y='-6%' width='112%' height='112%'>`
    + `<feTurbulence type='fractalNoise' baseFrequency='0.024 0.05' numOctaves='4' seed='${seed}' result='n'/>`
    + `<feDisplacementMap in='SourceGraphic' in2='n' scale='11' xChannelSelector='R' yChannelSelector='G'/>`
    + `</filter>`
    + `<rect x='7' y='7' width='286' height='386' fill='#fff' filter='url(%23d)'/>`
    + `</svg>`
  return `url("data:image/svg+xml,${svg.replace(/</g, '%3C').replace(/>/g, '%3E').replace(/#/g, '%23')}")`
}

// ── the frame vocabulary ───────────────────────────────────────────────────

/**
 * The gilt bezel. Rings are stacked `inset` shadows, painted first-on-top, so
 * each larger ring only shows in the annulus the previous one left — which is
 * how three concentric lines come out of three shadows without any of them
 * knowing the element's size.
 *
 * `heavy` is for the big carved surfaces (the board, the detail panel, the
 * title plaque); `thin` is the same grammar at one ring, for the many small
 * plates that would look armoured in the full treatment.
 *
 * @param weight - how many rings the bezel carries.
 * @param lit - draw the outer gold glow, for a selected or hovered surface.
 * @param radius - corner rounding; the reference's metal is nearly square.
 */
export function frame(
  { weight = 'thin', lit = false, radius = 3 }:
  { weight?: 'heavy' | 'thin'; lit?: boolean; radius?: number } = {},
): CSSProperties {
  const rings = weight === 'heavy'
    ? [
        'inset 0 0 0 1px rgba(0,0,0,.5)',
        `inset 0 0 0 3px ${C.goldDim}`,
        'inset 0 0 0 4px rgba(0,0,0,.45)',
        `inset 0 0 0 5px ${C.gold}`,
      ]
    : [
        `inset 0 0 0 1px ${C.goldDim}`,
        'inset 0 0 0 2px rgba(0,0,0,.35)',
      ]
  return {
    border: `1px solid ${weight === 'heavy' ? 'rgba(0,0,0,.6)' : C.goldDeep}`,
    borderRadius: radius,
    boxShadow: [
      ...rings,
      // The bright inner hairline reads as a polished edge catching the lamp.
      'inset 0 1px 0 rgba(255,255,255,.07)',
      lit ? `0 0 0 1px ${C.gold}, 0 0 18px rgba(233,205,125,.45)` : '0 2px 10px rgba(0,0,0,.35)',
    ].join(', '),
  }
}

/** One L-shaped double-line corner bracket of an ornate frame. */
function Corner({ at, size }: { at: 'tl' | 'tr' | 'bl' | 'br'; size: number }): ReactElement {
  const place: CSSProperties = {
    tl: { top: 2, left: 2 },
    tr: { top: 2, right: 2, transform: 'rotate(90deg)' },
    br: { bottom: 2, right: 2, transform: 'rotate(180deg)' },
    bl: { bottom: 2, left: 2, transform: 'rotate(270deg)' },
  }[at]
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" aria-hidden="true"
      style={{ position: 'absolute', pointerEvents: 'none', ...place }}>
      <path d="M1 18 V6 Q1 1 6 1 H18" fill="none" stroke={C.gold} strokeWidth="1.8" />
      <path d="M5 18 V8 Q5 5 8 5 H18" fill="none" stroke={C.goldDim} strokeWidth="1" opacity=".8" />
      <path d="M1 6 L5 6 M6 1 L6 5" stroke={C.gold} strokeWidth="1.2" opacity=".7" />
      <circle cx="6" cy="6" r="1.5" fill={C.gold} />
    </svg>
  )
}

/** Four gilt corner brackets; the host element must be `position: relative`. */
export function Corners({ size = 18 }: { size?: number } = {}): ReactElement {
  return (
    <>
      <Corner at="tl" size={size} />
      <Corner at="tr" size={size} />
      <Corner at="bl" size={size} />
      <Corner at="br" size={size} />
    </>
  )
}

/** A gilt lozenge — the punctuation mark of this whole visual language. */
export function Lozenge({ size = 7, filled = true, tone = C.gold }: {
  size?: number; filled?: boolean; tone?: string
}): ReactElement {
  return (
    <svg width={size} height={size} viewBox="0 0 10 10" aria-hidden="true" style={{ flex: 'none' }}>
      <path d="M5 0 L10 5 L5 10 L0 5 Z" fill={filled ? tone : 'none'} stroke={tone} strokeWidth="1.4" />
    </svg>
  )
}

/**
 * The page's title banner: a carved plaque with notched ends, a double gilt
 * rule and a lozenge finial at each end. This is the single most recognisable
 * object in the whole language, so it is deliberately the most ornate.
 */
export function TitlePlaque({ children }: { children: string }): ReactElement {
  return (
    <div style={{
      position: 'relative',
      display: 'inline-flex', alignItems: 'center', gap: 14,
      padding: '7px 34px 9px',
      background: `linear-gradient(180deg, ${C.raised}, ${C.panelDeep})`,
      backgroundImage: FINE_GRAIN,
      // Notched ends: the plaque is cut from a bar rather than rounded off.
      clipPath: 'polygon(14px 0, calc(100% - 14px) 0, 100% 50%, calc(100% - 14px) 100%, 14px 100%, 0 50%)',
      boxShadow: `inset 0 0 0 1px ${C.goldDim}, inset 0 0 0 2px rgba(0,0,0,.4),`
        + ' inset 0 2px 8px rgba(0,0,0,.35), 0 4px 14px rgba(0,0,0,.4)',
    }}>
      <Lozenge size={8} />
      <span style={{
        fontFamily: TITLE, fontSize: 25, letterSpacing: 9, lineHeight: 1.25,
        // Text-indent balances the tracking, which otherwise pads only the right.
        textIndent: 9,
        color: C.gold,
        textShadow: '0 1px 0 rgba(0,0,0,.55), 0 0 14px rgba(233,205,125,.28)',
      }}>
        {children}
      </span>
      <Lozenge size={8} />
    </div>
  )
}

/** A section heading inside a panel: lozenge, gilt label, then a rule running
 * out to the panel's edge. The detail panel's whole rhythm is these. */
export function SectionHead({ children }: { children: string }): ReactElement {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 7, width: '100%' }}>
      <Lozenge size={6} />
      <span style={{
        fontFamily: BRUSH, fontSize: 12, letterSpacing: 3, whiteSpace: 'nowrap',
        color: C.gold,
      }}>
        {children}
      </span>
      <span style={{ flex: 1, height: 1, background: `linear-gradient(90deg, ${C.goldDim}, transparent)` }} />
    </div>
  )
}

/** A centred fleuron between two hairlines — the guild's quiet divider. */
export function Fleuron({ children = '❖' }: { children?: string }): ReactElement {
  return (
    <span aria-hidden style={{ display: 'flex', alignItems: 'center', gap: 8, width: '100%' }}>
      <span style={{ flex: 1, height: 1, background: C.rule }} />
      <span style={{ color: C.goldDim, fontSize: 10, lineHeight: 1 }}>{children}</span>
      <span style={{ flex: 1, height: 1, background: C.rule }} />
    </span>
  )
}

/**
 * The chronicle divider: hairlines flowing into mirrored flourish curls
 * around a lozenge boss. Fixed-width centre so the curls never stretch.
 */
export function Scrollwork(): ReactElement {
  return (
    <span aria-hidden style={{ display: 'flex', alignItems: 'center', gap: 10, width: '100%' }}>
      <span style={{ flex: 1, height: 1, background: `linear-gradient(90deg, transparent, ${C.goldDim})` }} />
      <svg width="150" height="14" viewBox="0 0 150 14" style={{ flex: 'none' }}>
        <path d="M2 7 C22 1, 40 13, 58 7 M8 7 c3 -3 7 -3 9 0" fill="none" stroke={C.gold} strokeWidth="1" opacity=".8" />
        <path d="M148 7 C128 1, 110 13, 92 7 M142 7 c-3 -3 -7 -3 -9 0" fill="none" stroke={C.gold} strokeWidth="1" opacity=".8" />
        <path d="M75 1.5 L80.5 7 L75 12.5 L69.5 7 Z" fill="none" stroke={C.gold} strokeWidth="1.2" />
        <path d="M75 4.5 L77.5 7 L75 9.5 L72.5 7 Z" fill={C.gold} opacity=".8" />
        <circle cx="62" cy="7" r="1.2" fill={C.gold} opacity=".7" />
        <circle cx="88" cy="7" r="1.2" fill={C.gold} opacity=".7" />
      </svg>
      <span style={{ flex: 1, height: 1, background: `linear-gradient(90deg, ${C.goldDim}, transparent)` }} />
    </span>
  )
}

// ── physical objects ───────────────────────────────────────────────────────

/** The brass nail a bill hangs from. Literal brass: it is a physical object.
 * `at` overrides the anchor so a sheet can be pinned at its corners too. */
export function Pin({ at }: { at?: CSSProperties }): ReactElement {
  return (
    <span aria-hidden style={{
      position: 'absolute', top: -4, left: '50%', width: 9, height: 9, marginLeft: -4.5,
      borderRadius: '50%',
      background: 'radial-gradient(circle at 35% 30%, #e0c88e, #7a5c28 55%, #46340f)',
      boxShadow: '0 1px 3px rgba(0,0,0,.6)',
      ...at,
    }} />
  )
}

/** A stamped wax disc; carries one glyph. Crimson in both palettes. */
export function Seal({ size = 22, glyph = '✶' }: { size?: number; glyph?: string }): ReactElement {
  return (
    <span aria-hidden style={{
      display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
      width: size, height: size, borderRadius: '50%', flex: 'none',
      background: 'radial-gradient(circle at 38% 32%, #b0453a, #8c2f26 58%, #641e18)',
      boxShadow: 'inset 0 0 0 2px rgba(0,0,0,.16), inset 0 1px 1px rgba(255,255,255,.22), 0 2px 4px rgba(0,0,0,.45)',
      color: 'rgba(246,236,216,.88)', fontSize: size * .5, lineHeight: 1,
    }}>
      {glyph}
    </span>
  )
}

/**
 * The wax seal that closes a poster's bottom edge, with two ribbon tails
 * hanging below it — the reference's most distinctive card detail. Rendered
 * as an absolutely-positioned overhang, so it costs the card no height.
 */
export function WaxRibbon({ tone = '#8c2f26', glyph = '✶' }: { tone?: string; glyph?: string }): ReactElement {
  const tail: CSSProperties = {
    position: 'absolute', top: 8, width: 9, height: 15,
    background: `linear-gradient(180deg, ${tone}, rgba(0,0,0,.5))`,
    clipPath: 'polygon(0 0, 100% 0, 100% 100%, 50% 74%, 0 100%)',
    boxShadow: '0 2px 3px rgba(0,0,0,.4)',
  }
  return (
    <span aria-hidden style={{
      position: 'absolute', bottom: -13, left: '50%', marginLeft: -11,
      width: 22, height: 22,
    }}>
      <span style={{ ...tail, left: -1, transform: 'rotate(-13deg)' }} />
      <span style={{ ...tail, right: -1, transform: 'rotate(13deg)' }} />
      <span style={{ position: 'relative', display: 'block' }}><Seal size={22} glyph={glyph} /></span>
    </span>
  )
}

/** A minted guild coin. Literal brass, so it reads as metal on parchment and
 * on stone alike — the alias gold is tuned for text, not for a disc. */
export function Coin({ size = 13 }: { size?: number }): ReactElement {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" aria-hidden="true" style={{ flex: 'none' }}>
      <circle cx="8" cy="8" r="7" fill="#d4ac33" />
      <circle cx="8" cy="8" r="7" fill="none" stroke="#6b5018" strokeWidth="1.2" />
      <circle cx="8" cy="8" r="4.7" fill="none" stroke="#6b5018" strokeWidth=".7" opacity=".6" />
      <path d="M8 5 L10.6 8 L8 11 L5.4 8 Z" fill="#6b5018" opacity=".8" />
    </svg>
  )
}

/** A bounty figure: coin, then the amount in tabular numerals. `tone` is the
 * caller's job — deep gold on parchment, bright gold on a stone panel. */
export function Gold({ amount, size = 12, tone = C.goldDeep }: {
  amount: number; size?: number; tone?: string
}): ReactElement {
  return (
    <span style={{
      display: 'inline-flex', alignItems: 'center', gap: 4,
      color: tone, fontSize: size, fontFamily: FANTASY,
      fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap',
    }}>
      <Coin size={size + 1} />
      {amount}
    </span>
  )
}

// ── icons the chrome is built from ─────────────────────────────────────────

/** A bill on a nail — the board's mark. Follows the host's text colour. */
export function BillIcon({ size = 14 }: { size?: number } = {}): ReactElement {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" aria-hidden="true" style={{ flex: 'none' }}>
      <path d="M8 1.5 L14.5 8 L8 14.5 L1.5 8 Z" fill="none" stroke="currentColor" strokeWidth="1.4" />
      <path d="M8 5 L11 8 L8 11 L5 8 Z" fill="currentColor" opacity=".8" />
    </svg>
  )
}

/** Crossed swords — the register's mark. The ⚔ glyph collapses to a thin ✕
 * in the serif stack, which reads as "close"; a drawn icon cannot. */
export function SwordsIcon({ size = 14 }: { size?: number } = {}): ReactElement {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" aria-hidden="true" style={{ flex: 'none' }}>
      <path d="M3 2 L11.5 10.5 M13 2 L4.5 10.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
      <path d="M9.5 12.5 L12.5 9.5 M3.5 9.5 L6.5 12.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      <path d="M11 12 l2 2 M5 12 l-2 2" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  )
}

/** A wax chop — the mark of something awaiting the guildmaster. */
export function StampIcon({ size = 14 }: { size?: number } = {}): ReactElement {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" aria-hidden="true" style={{ flex: 'none' }}>
      <rect x="2.5" y="2.5" width="11" height="11" rx="1.5" fill="none" stroke="currentColor" strokeWidth="1.3" />
      <path d="M5.5 8.2 L7.2 10 L10.6 6.2" fill="none" stroke="currentColor" strokeWidth="1.6"
        strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

/** A ring of arrows — refresh, drawn rather than glyphed so it matches. */
export function RefreshIcon({ size = 14 }: { size?: number } = {}): ReactElement {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" aria-hidden="true" style={{ flex: 'none' }}>
      <path d="M13 8 a5 5 0 1 1 -1.6 -3.7" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      <path d="M13 1.5 V4.8 H9.7" fill="none" stroke="currentColor" strokeWidth="1.5"
        strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

/** A speech scroll — the way back to the conversation. */
export function SpeechIcon({ size = 14 }: { size?: number } = {}): ReactElement {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" aria-hidden="true" style={{ flex: 'none' }}>
      <path d="M2.5 3.5 h11 v7 h-6 l-3.2 2.6 V10.5 h-1.8 z" fill="none" stroke="currentColor" strokeWidth="1.3"
        strokeLinejoin="round" />
      <path d="M5 6.4 h6 M5 8.4 h4" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
    </svg>
  )
}

/** A chevron back along the way you came — the passage out of a lane. */
export function BackIcon({ size = 14 }: { size?: number } = {}): ReactElement {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" aria-hidden="true" style={{ flex: 'none' }}>
      <path d="M8.8 3.4 L4.2 8 L8.8 12.6" fill="none" stroke="currentColor" strokeWidth="1.6"
        strokeLinecap="round" strokeLinejoin="round" />
      <path d="M4.6 8 H13.2" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  )
}

/** A quill — posting a new bill. */
export function QuillIcon({ size = 14 }: { size?: number } = {}): ReactElement {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" aria-hidden="true" style={{ flex: 'none' }}>
      <path d="M13.5 2.5 C9 3 5.5 5.5 4.2 9.8 L6.6 12 C10.6 10.2 13 6.9 13.5 2.5 Z"
        fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" />
      <path d="M2.5 13.5 L6.2 9.6" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  )
}

// ── meters, tiles and controls ─────────────────────────────────────────────

/**
 * A bounty's grade, 1–5, on the same thresholds `rankOf` reads gold at.
 *
 * DERIVED, never stored: the bounty is the user's own statement of what a job
 * is worth, and a grade is just that number bracketed. Storing a difficulty
 * would be inventing a fact nobody supplied (CLAUDE.md §5).
 */
export function gradeOf(bounty: number): number {
  if (bounty >= 5000) return 5
  if (bounty >= 2000) return 4
  if (bounty >= 800) return 3
  if (bounty >= 200) return 2
  return 1
}

/**
 * The grade meter: a wax-red escutcheon, then five lozenges of which `grade`
 * are struck. Labelled 赏格 rather than the reference's 危险等级 — we know
 * what a job pays, we do not know what it costs.
 */
export function GradeMeter({ bounty, label = true }: { bounty: number; label?: boolean }): ReactElement {
  const grade = gradeOf(bounty)
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
      <span aria-hidden style={{
        display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
        width: 17, height: 18, flex: 'none',
        background: 'linear-gradient(180deg, #a3382c, #6d211a)',
        clipPath: 'polygon(0 0, 100% 0, 100% 62%, 50% 100%, 0 62%)',
        boxShadow: 'inset 0 1px 0 rgba(255,255,255,.22)',
        color: 'rgba(246,236,216,.9)', fontSize: 9, lineHeight: 1, paddingBottom: 3,
      }}>
        ✦
      </span>
      {label
        ? <span style={{ fontFamily: BRUSH, fontSize: 11, letterSpacing: 1.5, color: C.inkFaint }}>赏格</span>
        : null}
      <span style={{ display: 'inline-flex', gap: 3 }} title={`赏格 ${grade} / 5`}>
        {Array.from({ length: 5 }, (_, i) => (
          <Lozenge key={i} size={7} filled={i < grade} tone={i < grade ? '#c0392b' : C.inkFaint} />
        ))}
      </span>
    </span>
  )
}

/** A recessed reward tile: gilt-rimmed well, an emblem, a tabular figure. */
export function RewardTile({ icon, value, note }: {
  icon: ReactNode; value: string; note?: string
}): ReactElement {
  return (
    <div style={{
      display: 'flex', alignItems: 'center', gap: 8,
      padding: '8px 12px', minWidth: 0,
      background: C.panelDeep,
      ...frame({ radius: 4 }),
    }}>
      <span style={{ display: 'inline-flex', color: C.gold, flex: 'none' }}>{icon}</span>
      <span style={{ minWidth: 0 }}>
        <span style={{
          display: 'block', fontFamily: FANTASY, fontSize: 15, lineHeight: 1.2,
          fontVariantNumeric: 'tabular-nums', color: C.gold,
        }}>
          {value}
        </span>
        {note === undefined ? null
          : <span style={{ display: 'block', fontSize: 10, color: C.inkFaint, marginTop: 1 }}>{note}</span>}
      </span>
    </div>
  )
}

/** One reading in the resource bar. */
export interface HudItem {
  readonly icon: ReactNode
  readonly value: number
  readonly title: string
}

/** The resource bar: one gilt-rimmed capsule of readings, hairline-divided.
 * Every figure in it is derived — the guild stores no totals (CLAUDE.md §5). */
export function Hud({ items }: { items: readonly HudItem[] }): ReactElement {
  return (
    <div style={{
      display: 'inline-flex', alignItems: 'center',
      padding: '5px 4px',
      background: `linear-gradient(180deg, ${C.panel}, ${C.panelDeep})`,
      ...frame({ radius: 20 }),
    }}>
      {items.map((item, i) => (
        <span key={item.title} title={item.title} style={{
          display: 'inline-flex', alignItems: 'center', gap: 5,
          padding: '0 12px',
          borderLeft: i === 0 ? 'none' : `1px solid ${C.rule}`,
        }}>
          <span style={{ display: 'inline-flex', color: C.gold }}>{item.icon}</span>
          <span style={{
            fontFamily: FANTASY, fontSize: 13, fontVariantNumeric: 'tabular-nums', color: C.ink,
          }}>
            {item.value}
          </span>
        </span>
      ))}
    </div>
  )
}

/**
 * A carved square icon button — the chrome's utility control. Kept to icons
 * only: the reference's top-right cluster is unlabelled, and a text label
 * would break the rhythm the plaque sets.
 */
export function IconTile({ icon, title, onClick, lit = false }: {
  icon: ReactNode; title: string; onClick: () => void; lit?: boolean
}): ReactElement {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      onClick={onClick}
      style={{
        display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
        width: 32, height: 32, flex: 'none', padding: 0,
        background: `linear-gradient(180deg, ${C.panel}, ${C.panelDeep})`,
        color: C.gold,
        cursor: 'pointer',
        ...frame({ lit, radius: 3 }),
      }}
    >
      {icon}
    </button>
  )
}

/**
 * The call to action: a steel-blue plate under a gilt rim, corners clipped
 * like beaten metal. One per surface — it is the reference's single loudest
 * object, and two of them on one panel would make neither read as the answer.
 */
export function Cta({ children, onClick, disabled, title, tone }: {
  children: ReactNode
  onClick: () => void
  disabled?: boolean | undefined
  title?: string | undefined
  /** Override the plate's fill; the guild uses wax for paying a bounty. */
  tone?: string | undefined
}): ReactElement {
  const off = disabled === true
  const fill = tone ?? C.cta
  return (
    <button
      type="button"
      title={title}
      disabled={off}
      onClick={onClick}
      style={{
        position: 'relative',
        width: '100%', padding: '11px 14px',
        fontFamily: TITLE, fontSize: 16, letterSpacing: 5, textIndent: 5,
        color: off ? C.inkFaint : C.gold,
        background: off
          ? C.panelDeep
          : `linear-gradient(180deg, ${fill}, rgba(0,0,0,.45)), ${fill}`,
        border: `1px solid ${off ? C.rule : C.goldDim}`,
        borderRadius: 2,
        clipPath: 'polygon(9px 0, calc(100% - 9px) 0, 100% 9px, 100% calc(100% - 9px),'
          + ' calc(100% - 9px) 100%, 9px 100%, 0 calc(100% - 9px), 0 9px)',
        boxShadow: off ? 'none'
          : 'inset 0 1px 0 rgba(255,255,255,.18), inset 0 -2px 6px rgba(0,0,0,.4), 0 3px 10px rgba(0,0,0,.4)',
        textShadow: off ? 'none' : '0 1px 2px rgba(0,0,0,.6)',
        cursor: off ? 'not-allowed' : 'pointer',
        transition: 'filter .14s',
      }}
      onMouseEnter={e => { if (!off) e.currentTarget.style.filter = 'brightness(1.22)' }}
      onMouseLeave={e => { e.currentTarget.style.filter = 'none' }}
    >
      {children}
    </button>
  )
}

// ── the poster's illustration ──────────────────────────────────────────────

/** Where the host serves the guild's own files. */
export const ASSETS = '/rpg-asset'

/**
 * The painted scenes a bill can carry, served as files by the host.
 *
 * 0–4 are the commissioned set; 5–7 are public-domain romantic paintings
 * (Friedrich, Martin, Aivazovsky — see assets/art/SOURCES.txt) picked for the
 * same nocturne palette. The unifying cool wash below is what lets a 19th-c.
 * oil sit next to the commissioned pieces without the wall reading as a
 * scrapbook; anything warm-toned failed that test and stayed out.
 */
const SCENES = 8

/**
 * The painting at the heart of a poster.
 *
 * Real artwork, not a generated device: an earlier pass drew heraldic charges
 * in SVG because the plugin shipped no assets, and abstract shapes on a wanted
 * bill read as a placeholder no matter how carefully they were drawn.
 *
 * Five paintings across a wall of bills means repeats, so the crop does the
 * rest of the work: the hash picks BOTH the scene and where in it the frame
 * sits, which makes two bills sharing a painting look like two views of the
 * same place rather than one image pasted twice. Both are keyed off the quest
 * id, so a bill's picture never changes under it.
 *
 * `loading="lazy"` matters here — a filtered board can hold dozens of these.
 */
export function Scene({ id, height = 72 }: { id: string; height?: number }): ReactElement {
  const h = hashOf(id)
  const pick = h % SCENES
  const x = 15 + ((h >> 4) % 71)
  const y = 20 + ((h >> 9) % 61)
  return (
    <div style={{
      position: 'relative', height, overflow: 'hidden',
      background: '#0b1220',
      ...frame({ radius: 2 }),
    }}>
      <img
        src={`${ASSETS}/art/scene-${pick}.jpg`}
        alt=""
        aria-hidden="true"
        loading="lazy"
        decoding="async"
        // A painting that fails to arrive should leave the dark mount and its
        // vignette, not the browser's broken-image glyph. Decorative art is
        // the one place quiet degradation beats failing loudly (§7 is about
        // rows a user must be able to act on; nobody acts on a picture).
        onError={e => { e.currentTarget.style.display = 'none' }}
        style={{
          display: 'block', width: '100%', height: '100%',
          objectFit: 'cover', objectPosition: `${x}% ${y}%`,
        }}
      />
      {/* A vignette and a cool wash, so every scene sits in the same world as
          the chrome instead of five different photographs. */}
      <span aria-hidden style={{
        position: 'absolute', inset: 0, pointerEvents: 'none',
        background: 'radial-gradient(120% 120% at 50% 45%, transparent 45%, rgba(0,0,0,.6) 100%),'
          + ' linear-gradient(180deg, rgba(10,16,28,.12), rgba(10,16,28,.42))',
      }} />
    </div>
  )
}

// ── composite surfaces ─────────────────────────────────────────────────────

/**
 * The paper a poster is written on: parchment fill, fiber grain, deckled
 * shadow. Spread into a card's style; the caller adds its own frame.
 */
export const PAPER_CARD: CSSProperties = {
  background: C.paper,
  backgroundImage: PARCHMENT_GRAIN,
  color: C.paperInk,
  boxShadow: PAPER_SHADOW,
  borderRadius: 2,
}

/** A recessed writing well for form fields: gilt hairline, inner shade. */
export const FIELD_WELL: CSSProperties = {
  background: C.panelDeep,
  border: `1px solid ${C.ruleStrong}`,
  borderRadius: 2,
  boxShadow: 'inset 0 1px 4px rgba(0,0,0,.35)',
  color: C.ink,
  fontFamily: 'inherit',
}

/** The carved rim of the notice board: heavy bezel plus a sunken face. */
export const BOARD_FRAME: CSSProperties = {
  ...frame({ weight: 'heavy', radius: 3 }),
}

/**
 * The board's face: the timber tone darkened toward its own edges, plus fine
 * noise — cork under lamplight. No plank stripes: the posters and their nails
 * carry the physicality, and stripes behind them read as dirt.
 */
export const BOARD_FACE =
  `radial-gradient(120% 90% at 50% 0%, rgba(255,255,255,.06), transparent 60%),`
  + ` linear-gradient(180deg, rgba(0,0,0,.14), rgba(0,0,0,.34)), ${FINE_GRAIN}`

/** A point on a circle centred at (50,50), angle measured from twelve o'clock. */
function onCircle(radius: number, degrees: number): [number, number] {
  const rad = ((degrees - 90) * Math.PI) / 180
  return [50 + radius * Math.cos(rad), 50 + radius * Math.sin(rad)]
}

/** The tick ring: alternating long and short marks, like a spell's graduation. */
const TICKS = Array.from({ length: 24 }, (_, i) => {
  const inner = i % 2 === 0 ? 33.5 : 36.5
  const [x1, y1] = onCircle(inner, i * 15)
  const [x2, y2] = onCircle(41, i * 15)
  return `M${x1.toFixed(1)} ${y1.toFixed(1)} L${x2.toFixed(1)} ${y2.toFixed(1)}`
}).join(' ')

/** Two overlaid triangles — the hexagram inside the ring. */
const HEXAGRAM = [0, 60].map(offset => {
  const pts = [0, 120, 240].map(a => onCircle(27, a + offset).map(n => n.toFixed(1)).join(' '))
  return `M${pts.join(' L')} Z`
}).join(' ')

/** Nodes where the hexagram meets its ring. */
const NODES = Array.from({ length: 6 }, (_, i) => onCircle(27, i * 60))

/**
 * The guildmaster's chop: an arcane circle pressed into the bill once a
 * delivery has been accepted.
 *
 * Ink, not sticker — `mixBlendMode: 'multiply'` is what makes it read as
 * pigment soaking into the sheet rather than a badge lying on top, so the
 * paper's fibre and stains show straight through it. It lands with the same
 * settle as a real chop being pressed, then keeps a slow arcane glow.
 *
 * Deliberately BIG and off-square: a verdict should deface the bill. A neat
 * little corner mark reads as metadata, and this is not metadata — it is the
 * moment the guild paid out.
 */
export function MagicSeal(
  { char, size = 108, tone = '#a3302a', tilt: lean = -14 }:
  { char: string; size?: number; tone?: string; tilt?: number },
): ReactElement {
  return (
    // Two elements because transforms do not compose across a keyframe: the
    // press animates scale, the lean stays on the outer wrapper, and neither
    // clobbers the other.
    <span aria-hidden style={{
      display: 'inline-block', width: size, height: size, flex: 'none',
      transform: `rotate(${lean}deg)`,
      mixBlendMode: 'multiply',
      animation: 'rpg-arcane 3.4s ease-in-out .3s infinite backwards',
      pointerEvents: 'none',
    }}>
      <svg width={size} height={size} viewBox="0 0 100 100"
        style={{ display: 'block', animation: 'rpg-press .3s cubic-bezier(.2,1.4,.5,1) backwards' }}>
        <g fill="none" stroke={tone} strokeLinecap="round">
          <circle cx="50" cy="50" r="47" strokeWidth="2.6" />
          <circle cx="50" cy="50" r="42.5" strokeWidth=".9" opacity=".8" />
          <circle cx="50" cy="50" r="31" strokeWidth="1.7" />
          <circle cx="50" cy="50" r="17.5" strokeWidth=".9" opacity=".75" />
          <path d={TICKS} strokeWidth="1.5" opacity=".85" />
          <path d={HEXAGRAM} strokeWidth="1.4" opacity=".9" />
        </g>
        {NODES.map(([x, y], i) => (
          <circle key={i} cx={x} cy={y} r="2.4" fill={tone} opacity=".9" />
        ))}
        <text
          x="50" y="50" textAnchor="middle" dominantBaseline="central"
          fill={tone} fontFamily={TITLE} fontSize="21" fontWeight="700"
        >
          {char}
        </text>
      </svg>
    </span>
  )
}

/**
 * A red chop pressed over paper — the classic wanted-poster stamp. Carved
 * face, slightly rotated, translucent so the paper shows through the ink;
 * lands with a settle animation like a real chop being pressed.
 *
 * `tone` is the ink on the pad: cinnabar by default, ash for a failed bill —
 * the settled archive folds both endings onto one board, and the stamp's
 * colour is what tells them apart at mini-poster size. The per-layer alphas
 * are mixed from it so a caller passes one colour, not three.
 */
export function InkStamp({ char, size = 30, tone = 'rgb(163,51,39)' }: {
  char: string; size?: number; tone?: string | undefined
}): ReactElement {
  return (
    <span aria-hidden style={{
      display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
      width: size, height: size, flex: 'none',
      border: `2px solid color-mix(in srgb, ${tone} 75%, transparent)`,
      boxShadow: `inset 0 0 0 3px color-mix(in srgb, ${tone} 28%, transparent)`,
      borderRadius: 5,
      color: `color-mix(in srgb, ${tone} 88%, transparent)`,
      fontFamily: TITLE,
      fontSize: size * .56, lineHeight: 1, fontWeight: 700,
      transform: 'rotate(-11deg)',
      opacity: .9,
      animation: 'rpg-stamp .3s ease-out backwards',
      pointerEvents: 'none',
    }}>
      {char}
    </span>
  )
}

/**
 * Rank progression, derived from gold exactly like `rankOf` — the bar answers
 * "how far to the next rank" without storing anything new.
 */
export function nextRank(gold: number): { pct: number; label: string } {
  const steps: readonly [number, string][] = [[200, '铜牌'], [800, '银牌'], [2000, '金牌'], [5000, '传说']]
  let floor = 0
  for (const [at, name] of steps) {
    if (gold < at) return { pct: (gold - floor) / (at - floor), label: `距${name}还差 ${at - gold}` }
    floor = at
  }
  return { pct: 1, label: '传说 · 已至顶点' }
}

/** The progress bar under a member sheet: sunken track, gilt fill, ticks. */
export function RankBar({ gold }: { gold: number }): ReactElement {
  const { pct, label } = nextRank(gold)
  return (
    <div>
      <div style={{
        position: 'relative', height: 6, borderRadius: 3, overflow: 'hidden',
        background: C.panelDeep, border: `1px solid ${C.rule}`,
        boxShadow: 'inset 0 1px 3px rgba(0,0,0,.4)',
      }}>
        <div style={{
          position: 'absolute', inset: 0, width: `${Math.max(2, pct * 100)}%`,
          background: `linear-gradient(180deg, ${C.gold}, ${C.goldDim})`,
          borderRadius: 2,
          transformOrigin: 'left center',
          animation: 'rpg-fill .7s ease-out backwards',
        }} />
        <div style={{
          position: 'absolute', inset: 0,
          background: 'repeating-linear-gradient(90deg, transparent 0 24.6%, rgba(0,0,0,.34) 24.6% 25.4%)',
        }} />
      </div>
      <div style={{ fontSize: 10, color: C.inkFaint, marginTop: 3, letterSpacing: .5 }}>{label}</div>
    </div>
  )
}

// ── atmosphere ─────────────────────────────────────────────────────────────

/**
 * Keyframes the ornament layer rides on. Rendered as a plain <style> tag by
 * each guild root (duplicate mounting is harmless — identical rules), because
 * inline styles cannot declare @keyframes and the guild owns no stylesheet.
 * Names are rpg- prefixed so they cannot collide with dsh's own animations.
 */
export function RpgFx(): ReactElement {
  return (
    <style>{`
@keyframes rpg-ember {
  0%, 100% { filter: drop-shadow(0 0 4px rgba(233,205,125,.35)); }
  47% { filter: drop-shadow(0 0 10px rgba(233,205,125,.62)); }
  62% { filter: drop-shadow(0 0 6px rgba(233,205,125,.45)); }
}
@keyframes rpg-shimmer {
  from { background-position: -360px 0; }
  to { background-position: calc(100% + 360px) 0; }
}
@keyframes rpg-sway {
  from { transform: rotate(-0.6deg); }
  to { transform: rotate(0.7deg); }
}
@keyframes rpg-lantern {
  0%, 100% { opacity: .72; }
  43% { opacity: 1; }
  57% { opacity: .84; }
  71% { opacity: .95; }
}
@keyframes rpg-mote {
  0% { transform: translate(0, 0) scale(1); opacity: 0; }
  12% { opacity: var(--mote-peak, .55); }
  85% { opacity: .25; }
  100% { transform: translate(var(--mote-drift, 14px), -46vh) scale(.6); opacity: 0; }
}
@keyframes rpg-rise {
  from { opacity: 0; transform: translateY(10px); }
  to { opacity: 1; transform: translateY(0); }
}
@keyframes rpg-stamp {
  from { opacity: 0; transform: rotate(-22deg) scale(1.7); }
  60% { opacity: .95; transform: rotate(-9deg) scale(.94); }
  to { opacity: .9; transform: rotate(-11deg) scale(1); }
}
@keyframes rpg-fill {
  from { transform: scaleX(0); }
  to { transform: scaleX(1); }
}
@keyframes rpg-glow {
  0%, 100% { box-shadow: inset 0 1px 1px rgba(255,255,255,.4), inset 0 -1px 2px rgba(0,0,0,.3), 0 0 4px rgba(233,205,125,.35); }
  50% { box-shadow: inset 0 1px 1px rgba(255,255,255,.4), inset 0 -1px 2px rgba(0,0,0,.3), 0 0 12px rgba(233,205,125,.7); }
}
/* The arcane chop keeps breathing after it lands — ink that has not quite
   finished being magic. Opacity only, so it costs nothing to animate. */
@keyframes rpg-arcane {
  0%, 100% { opacity: .76; }
  50% { opacity: .93; }
}
/* The chop coming down. Scale only: the lean lives on the wrapper, and a
   keyframe naming the whole transform property would throw it away. */
@keyframes rpg-press {
  from { opacity: 0; transform: scale(1.8); }
  70% { transform: scale(.94); }
  to { opacity: 1; transform: scale(1); }
}
/* The two writing surfaces' pseudo-states — inline styles cannot reach
   ::placeholder or :focus, and !important is required to outrank the inline
   base styles. Ink wells sit on parchment (sepia), stone wells on panels
   (gilt); the UA's gray-blue defaults haunt both. */
.rpg-ink-well::placeholder { color: rgba(74,54,24,.52); }
.rpg-ink-well:focus {
  outline: none !important;
  border-color: rgba(96,66,22,.75) !important;
  background: rgba(255,252,240,.60) !important;
}
.rpg-stone-well::placeholder { color: var(--dsw-alias-label-dimmed); }
.rpg-stone-well:focus {
  outline: none !important;
  border-color: rgba(201,162,60,.60) !important;
  box-shadow: inset 0 1px 4px rgba(0,0,0,.35), 0 0 10px rgba(233,205,125,.20) !important;
}
`}</style>
  )
}

/**
 * Golden dust drifting up through the hall — the lamplight made visible.
 * Purely decorative: fixed positions and timings derived from the index (no
 * randomness, so re-renders never reshuffle the air), pointer-transparent,
 * and cheap (transform/opacity only).
 */
export function Motes({ count = 12 }: { count?: number }): ReactElement {
  return (
    <div aria-hidden style={{ position: 'absolute', inset: 0, overflow: 'hidden', pointerEvents: 'none' }}>
      {Array.from({ length: count }, (_, i) => {
        const left = (i * 137 + 29) % 100
        const size = 2 + ((i * 53) % 3)
        const dur = 9 + ((i * 71) % 8)
        const delay = -((i * 97) % (dur * 10)) / 10
        const drift = ((i * 61) % 36) - 18
        return (
          <span key={i} style={{
            position: 'absolute', left: `${left}%`, bottom: '6%',
            width: size, height: size, borderRadius: '50%',
            background: 'radial-gradient(circle, rgba(240,214,140,.95), rgba(217,178,58,0) 70%)',
            animation: `rpg-mote ${dur}s linear ${delay}s infinite`,
            ['--mote-drift' as never]: `${drift}px`,
            ['--mote-peak' as never]: `${.35 + ((i * 41) % 30) / 100}`,
          }} />
        )
      })}
    </div>
  )
}
