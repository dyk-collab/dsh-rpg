/**
 * 冒险者公会 — the navigation column.
 *
 * This REPLACES dsh's shipped sidebar (`sidebar` is single-occupant, so the
 * composition disables `ui-sidebar` and this takes the column). Taking it means
 * owing what it owed: the child seats declared here are the ones the shipped
 * sidebar declared, and re-declaring them is what keeps the session browser and
 * the settings entry alive inside the guild's chrome.
 *
 * It is navigation, not content. Picking 悬赏栏 or 名册 raises a guild page over
 * the main area; picking a session clears it and the conversation shows
 * through. That is why the column holds no board of its own.
 *
 * The column is the hall's stone wall: sidebar-fill token, lamplight falling
 * from the sign, an inner shadow off its right edge so the page beside it reads
 * as lit while the wall recedes. The rehosted session browser keeps rendering
 * its own rows inside this chrome — its colors follow the sidebar tokens the
 * theme layer overrides, which is what keeps one column from being two worlds.
 *
 * @module dsh-rpg-client/client/GuildSidebar
 */

import { useEffect, useRef, useState, type CSSProperties, type ReactElement, type ReactNode } from 'react'
import { renameWorkspaceHeading } from './chrome.ts'
import { setRailWidth, show, useHall, type View } from './store.ts'
import { BRUSH, FANTASY, TITLE } from './theme.ts'
import { BillIcon, C, Coin, Corners, FINE_GRAIN, Fleuron, frame, Lozenge, Pin, RpgFx, SwordsIcon } from './rpg.tsx'

/** The rail's own tone: the sidebar token, so dsh's rehosted rows agree. */
const RAIL = 'var(--dsw-specific-sidebar-fill)'

/**
 * The guild crest: an enamelled medallion — brass rim turned on a lathe, a
 * night-blue field, crossed swords whose tips and hilts peek past the shield
 * laid over them, and the guild's own mark (the ascending arrow — a commission
 * setting out) engraved on the shield. Literal metal colours on purpose: a
 * badge is a physical object, brass by sun and by candle (same rule as the
 * coin and the wax). Breathes like a lantern via rpg-ember.
 */
function Crest({ size = 34 }: { size?: number }): ReactElement {
  return (
    <svg width={size} height={size} viewBox="0 0 36 36" aria-hidden="true"
      style={{ animation: 'rpg-ember 3.6s ease-in-out infinite', flex: 'none' }}>
      <defs>
        <radialGradient id="rpg-crest-rim" cx="35%" cy="28%" r="85%">
          <stop offset="0%" stopColor="#f2d98e" />
          <stop offset="55%" stopColor="#c9a227" />
          <stop offset="100%" stopColor="#66490f" />
        </radialGradient>
      </defs>
      <circle cx="18" cy="18" r="17" fill="url(#rpg-crest-rim)" />
      <circle cx="18" cy="18" r="14" fill="#0f1929" stroke="#66490f" strokeWidth=".9" />
      <circle cx="18" cy="18" r="12.6" fill="none" stroke="rgba(233,205,125,.35)" strokeWidth=".7" />
      {/* Crossed swords, blades up — steel, so they read as arms racked
          BEHIND the shield rather than more gold on gold. */}
      <path d="M12.6 26.2 L25 8.8 M23.4 26.2 L11 8.8"
        fill="none" stroke="#93a9c8" strokeWidth="1.4" strokeLinecap="round" />
      <path d="M11.2 24.2 l3.4 2.4 M24.8 24.2 l-3.4 2.4"
        fill="none" stroke="#c9a227" strokeWidth="1.3" strokeLinecap="round" />
      <circle cx="12.2" cy="27.4" r="1" fill="#c9a227" />
      <circle cx="23.8" cy="27.4" r="1" fill="#c9a227" />
      <path d="M18 7.6 L26.6 10.8 v6.4 c0 5.6-4 9.3-8.6 11.6 C13 26.5 9.4 22.8 9.4 17.2 v-6.4 Z"
        fill="#152238" stroke="#e9cd7d" strokeWidth="1.5" strokeLinejoin="round" />
      <path d="M18 23 V12.4 M13.9 16.4 L18 12.2 L22.1 16.4" fill="none" stroke="#e9cd7d"
        strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="18" cy="25.6" r="1.2" fill="#e9cd7d" />
    </svg>
  )
}

/**
 * A short fall of chain: a face-on link then an edge-on one, which is all a
 * chain is at this size. Brass, like every other fitting the guild hammers
 * into its hall — the sign HANGS, and two hairlines read as string, not iron.
 */
function Chain(): ReactElement {
  return (
    <svg width="10" height="18" viewBox="0 0 10 18" aria-hidden="true">
      <ellipse cx="5" cy="5.2" rx="3.4" ry="4.6" fill="none" stroke="#a08334" strokeWidth="1.5" />
      <ellipse cx="5" cy="12.8" rx="1.6" ry="4.3" fill="none" stroke="#6b5018" strokeWidth="1.4" />
    </svg>
  )
}

/** One destination in the column: a carved plate, gilt-lit when it is the
 * page being shown — the same treatment the board's own rail uses. */
function NavRow(
  { icon, label, badge, active, onClick, wide }: {
    icon: ReactNode
    label: string
    badge?: number | undefined
    active: boolean
    onClick: () => void
    wide: boolean
  },
): ReactElement {
  const [hover, setHover] = useState(false)
  const style: CSSProperties = {
    display: 'flex', alignItems: 'center', gap: 10,
    width: '100%', padding: wide ? '8px 11px' : '8px 0',
    justifyContent: wide ? 'flex-start' : 'center',
    background: active
      ? 'linear-gradient(90deg, rgba(217,178,58,.20), rgba(217,178,58,.05))'
      : hover ? C.hover : 'transparent',
    border: `1px solid ${active ? C.goldDim : 'transparent'}`,
    borderRadius: 2,
    boxShadow: active ? 'inset 0 0 12px rgba(233,205,125,.16), 0 1px 4px rgba(0,0,0,.3)' : 'none',
    color: active ? C.gold : hover ? C.ink : C.inkSoft,
    cursor: 'pointer', fontSize: 13, fontFamily: 'inherit', textAlign: 'left',
    transition: 'background .12s, color .12s',
  }
  return (
    <button
      type="button"
      title={label}
      onClick={onClick}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      style={style}
    >
      <span style={{
        display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
        width: 16, color: active ? C.gold : C.inkFaint,
      }}>
        {icon}
      </span>
      {wide ? <span style={{ flex: 1, fontFamily: BRUSH, letterSpacing: 2.5 }}>{label}</span> : null}
      {wide && badge !== undefined && badge > 0
        ? <span style={{ fontSize: 11, color: active ? C.gold : C.goldDim, fontVariantNumeric: 'tabular-nums' }}>{badge}</span>
        : null}
    </button>
  )
}

/** A ruled section title with a small lozenge. */
function Rule({ children }: { children: ReactNode }): ReactElement {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '15px 12px 7px' }}>
      <span style={{
        fontFamily: BRUSH, fontSize: 11, letterSpacing: 3, color: C.inkFaint,
      }}>
        {children}
      </span>
      <span style={{ flex: 1, height: 1, background: C.rule }} />
      <Lozenge size={6} tone={C.goldDim} />
    </div>
  )
}

/** Props the frame and the slot system hand this column. */
export interface GuildSidebarProps {
  collapsed: boolean
  width: number
  renderSlot: (name: 'sidebar.workspaces' | 'sidebar.settings', props: never) => ReactNode
  startSession: () => void
}

export function GuildSidebar(props: GuildSidebarProps): ReactElement {
  const { collapsed, width, renderSlot, startSession } = props
  const { board, view } = useHall()
  const wide = !collapsed
  const worlds = useRef<HTMLDivElement>(null)

  // Pages start where this column ends; publishing the live width is what
  // keeps them aligned through the frame's collapse animation.
  useEffect(() => { setRailWidth(width) }, [width])

  // dsh's browser labels its region 工作区; in this hall it is 冒险大陆.
  // Done by observer because the locale seam refuses a second dictionary —
  // the whole story is on renameWorkspaceHeading.
  useEffect(() => {
    const root = worlds.current
    if (root === null) return undefined
    return renameWorkspaceHeading(root)
  }, [])

  const open = board?.quests.filter(q => q.status === 'open').length ?? 0
  const review = board?.quests.filter(q => q.status === 'review').length ?? 0
  const purse = board?.adventurers.reduce((sum, who) => sum + who.gold, 0) ?? 0

  const go = (next: View): void => { show(view === next ? undefined : next) }

  return (
    <div style={{
      height: '100%', display: 'flex', flexDirection: 'column',
      background: RAIL,
      // A quiet wall: lamplight falling from the sign, floor shadow pooling at
      // the bottom, near-invisible surface noise. The theme work is done by
      // the ornaments, never by texture behind text.
      backgroundImage: 'linear-gradient(180deg, rgba(217,178,58,.07), transparent 160px), '
        + 'radial-gradient(140% 50% at 50% 106%, rgba(0,0,0,.30), transparent 62%), '
        + FINE_GRAIN,
      color: C.ink,
      borderRight: `1px solid ${C.ruleStrong}`,
      boxShadow: 'inset -12px 0 20px -14px rgba(0,0,0,.7)',
      fontSize: 12, fontFamily: BRUSH, overflow: 'hidden',
    }}>
      <RpgFx />
      {/* The guild sign: a heavy plaque hung off the rail's top edge on two
          falls of chain, each biting a brass anchor on the frame. The whole
          assembly sways as one, and the lantern behind it throws a breathing
          halo down the wall. This is the hall's front door — deliberately the
          most worked object in the column. */}
      <div style={{ position: 'relative', padding: wide ? '0 12px 12px' : '0 6px 12px' }}>
        <div aria-hidden style={{
          position: 'absolute', inset: '-10px -20px auto', height: 150, pointerEvents: 'none',
          background: 'radial-gradient(60% 70% at 50% 0%, rgba(217,178,58,.18), transparent 72%)',
          animation: 'rpg-lantern 3.8s ease-in-out infinite',
        }} />
        <div style={{ animation: 'rpg-sway 5.4s ease-in-out infinite alternate', transformOrigin: '50% -6px' }}>
          <div aria-hidden style={{ display: 'flex', justifyContent: 'space-between', padding: '0 20%' }}>
            <Chain />
            <Chain />
          </div>
          <div style={{
            position: 'relative',
            padding: wide ? '12px 12px 10px' : '10px 4px 8px',
            background: C.panelDeep,
            // Lamplight brushing the plaque's brow, over the plate's own
            // gradient, with the stone's fine grain underneath both.
            backgroundImage: 'radial-gradient(130% 80% at 50% -12%, rgba(233,205,125,.12), transparent 58%), '
              + `linear-gradient(180deg, ${C.panel}, ${C.panelDeep}), ${FINE_GRAIN}`,
            ...frame({ weight: 'heavy', radius: 3 }),
          }}>
            {wide ? <Corners size={13} /> : null}
            {/* The anchors the chains bite into, and the keystone gem on the
                frame's brow — all outside the text's own column, so the plaque
                is ornate at its EDGES and quiet where it speaks. */}
            <Pin at={{ left: '20%', top: -4, marginLeft: 0 }} />
            <Pin at={{ left: 'auto', right: '20%', top: -4, marginLeft: 0 }} />
            {wide ? (
              <span aria-hidden style={{
                position: 'absolute', top: -5, left: '50%', marginLeft: -5,
                filter: 'drop-shadow(0 0 4px rgba(233,205,125,.6))',
              }}>
                <Lozenge size={10} />
              </span>
            ) : null}

            <div style={{
              display: 'flex', alignItems: 'center', gap: wide ? 11 : 0,
              justifyContent: wide ? 'flex-start' : 'center',
            }}>
              <Crest size={wide ? 36 : 26} />
              {wide ? (
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{
                    fontFamily: TITLE, fontSize: 18, letterSpacing: 4, color: C.gold,
                    textShadow: '0 1px 2px rgba(0,0,0,.6), 0 0 16px rgba(233,205,125,.3)',
                    whiteSpace: 'nowrap',
                  }}>
                    冒险者公会
                  </div>
                  {/* The sign's second language — engraver's Latin, tiny and
                      tracked wide, the way real guild boards carry one. */}
                  <div style={{
                    fontFamily: FANTASY, fontSize: 8, letterSpacing: 3.5,
                    color: C.inkFaint, marginTop: 3, whiteSpace: 'nowrap',
                  }}>
                    ADVENTURERS GUILD
                  </div>
                </div>
              ) : null}
            </div>

            {wide ? (
              <>
                <div style={{ margin: '9px 0 7px' }}><Fleuron>❖</Fleuron></div>
                {/* The ledger reading, derived as always (§5). */}
                <div style={{
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  gap: 5, fontSize: 10.5, color: C.inkFaint,
                }}>
                  <span style={{ letterSpacing: 2 }}>已发放</span>
                  <Coin size={11} />
                  <span style={{
                    fontFamily: FANTASY, fontSize: 12.5, color: C.gold,
                    fontVariantNumeric: 'tabular-nums',
                  }}>
                    {purse}
                  </span>
                </div>
              </>
            ) : null}
          </div>
        </div>
      </div>

      <div style={{ padding: wide ? '0 12px 4px' : '0 6px 4px' }}>
        <button
          type="button"
          // Clearing the view first is what makes the click VISIBLE: the new
          // session opens on the conversation surface, which the guild page
          // overlay would otherwise keep covered.
          onClick={() => { show(undefined); startSession() }}
          title="新的对话"
          style={{
            width: '100%', padding: wide ? '8px 10px' : '8px 0',
            fontFamily: BRUSH, letterSpacing: 2.5, fontSize: 12.5, color: C.gold,
            background: 'transparent', border: `1px solid ${C.ruleStrong}`,
            outline: `1px solid ${C.rule}`, outlineOffset: -3,
            borderRadius: 2, cursor: 'pointer',
          }}
        >
          {wide ? '✦ 新的对话' : '✦'}
        </button>
      </div>

      <Rule>{wide ? '公会' : '·'}</Rule>
      <div style={{ padding: wide ? '0 12px' : '0 6px', display: 'grid', gap: 3 }}>
        <NavRow icon={<BillIcon />} label="悬赏栏" badge={open + review} active={view === 'board'} wide={wide} onClick={() => go('board')} />
        <NavRow icon={<SwordsIcon />} label="冒险者名册" badge={board?.adventurers.length} active={view === 'roster'} wide={wide} onClick={() => go('roster')} />
      </div>

      {/* The shipped workspace/session browser, rehosted. It draws its own
          section header, so the guild does NOT add one — two headings over one
          list reads as a bug. The marker class scopes chrome.ts's re-dressing
          (map glyphs, lettering); the ref feeds the renaming observer. */}
      <div
        ref={worlds}
        className="rpg-worlds"
        style={{ flex: 1, overflowY: 'auto', minHeight: 0, marginTop: 4 }}
        // Picking a session means leaving the guild pages, otherwise the
        // conversation it selects would stay hidden behind them.
        onClickCapture={() => show(undefined)}
      >
        {renderSlot('sidebar.workspaces', { wide, expandSidebar: () => {} } as never)}
      </div>

      <div style={{ borderTop: `1px solid ${C.rule}`, padding: 6 }}>
        {renderSlot('sidebar.settings', { wide } as never)}
      </div>
    </div>
  )
}
