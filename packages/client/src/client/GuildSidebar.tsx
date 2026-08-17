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

import { useEffect, useState, type CSSProperties, type ReactElement, type ReactNode } from 'react'
import { setRailWidth, show, useHall, type View } from './store.ts'
import { BRUSH, FANTASY, TITLE } from './theme.ts'
import { BillIcon, C, Coin, FINE_GRAIN, frame, Lozenge, RpgFx, SwordsIcon } from './rpg.tsx'

/** The rail's own tone: the sidebar token, so dsh's rehosted rows agree. */
const RAIL = 'var(--dsw-specific-sidebar-fill)'

/** The guild crest, inline so it needs no asset route; breathes like a
 * lantern via the rpg-ember keyframes. */
function Crest({ size = 28 }: { size?: number }): ReactElement {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true"
      style={{ animation: 'rpg-ember 3.6s ease-in-out infinite' }}>
      <path d="M16 2 L29 7 v10 c0 7-6 12-13 15 C9 29 3 24 3 17 V7 Z"
        fill="none" stroke={C.gold} strokeWidth="1.5" />
      <path d="M16 9 v13 M11 13 l5-4 5 4" fill="none" stroke={C.gold}
        strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="16" cy="24.5" r="1.5" fill={C.gold} />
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

  // Pages start where this column ends; publishing the live width is what
  // keeps them aligned through the frame's collapse animation.
  useEffect(() => { setRailWidth(width) }, [width])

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
      {/* The guild sign, hung from the rail's top edge on two rope lines;
          the whole hanging assembly sways gently, and the lantern behind it
          throws a breathing halo down the wall. */}
      <div style={{ position: 'relative', padding: wide ? '0 12px 10px' : '0 6px 10px' }}>
        <div aria-hidden style={{
          position: 'absolute', inset: '-10px -20px auto', height: 130, pointerEvents: 'none',
          background: 'radial-gradient(60% 70% at 50% 0%, rgba(217,178,58,.18), transparent 72%)',
          animation: 'rpg-lantern 3.8s ease-in-out infinite',
        }} />
        <div style={{ animation: 'rpg-sway 5.4s ease-in-out infinite alternate', transformOrigin: '50% -4px' }}>
          <div aria-hidden style={{ display: 'flex', justifyContent: 'space-between', padding: '0 22%' }}>
            <span style={{ width: 1, height: 9, background: C.goldDim }} />
            <span style={{ width: 1, height: 9, background: C.goldDim }} />
          </div>
          <div style={{
            position: 'relative',
            display: 'flex', alignItems: 'center', gap: 10,
            padding: wide ? '11px 12px' : '11px 0',
            justifyContent: wide ? 'flex-start' : 'center',
            background: `linear-gradient(180deg, ${C.panel}, ${C.panelDeep})`,
            ...frame({ radius: 2 }),
          }}>
            <Crest size={wide ? 28 : 24} />
            {wide ? (
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontFamily: TITLE, fontSize: 17, letterSpacing: 3, color: C.gold }}>冒险者公会</div>
                <div style={{
                  display: 'flex', alignItems: 'center', gap: 4,
                  fontSize: 10, color: C.inkFaint, marginTop: 3,
                }}>
                  <span>已发放</span>
                  <Coin size={10} />
                  <span style={{ fontFamily: FANTASY, fontVariantNumeric: 'tabular-nums' }}>{purse}</span>
                </div>
              </div>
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
          list reads as a bug. */}
      <div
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
