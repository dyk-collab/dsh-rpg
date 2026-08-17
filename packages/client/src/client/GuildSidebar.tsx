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
 * @module dsh-rpg-client/client/GuildSidebar
 */

import { useEffect, useState, type CSSProperties, type ReactElement, type ReactNode } from 'react'
import { setRailWidth, show, useHall, type View } from './store.ts'
import { DISPLAY } from './theme.ts'

const V = {
  ground: 'var(--dsw-alias-bg-layer-2)',
  rule: 'var(--dsw-alias-border-l1)',
  ruleStrong: 'var(--dsw-alias-border-l2)',
  ink: 'var(--dsw-alias-label-primary)',
  inkSoft: 'var(--dsw-alias-label-secondary)',
  inkFaint: 'var(--dsw-alias-label-tertiary)',
  brass: 'var(--dsw-alias-state-warn-primary)',
  wax: 'var(--dsw-alias-state-error-primary)',
  hover: 'var(--dsw-alias-interactive-bg-hover)',
  active: 'var(--dsw-alias-interactive-bg-active)',
}

/** The guild crest, inline so it needs no asset route. */
function Crest({ size = 28 }: { size?: number }): ReactElement {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <path d="M16 2 L29 7 v10 c0 7-6 12-13 15 C9 29 3 24 3 17 V7 Z"
        fill="none" stroke={V.brass} strokeWidth="1.5" />
      <path d="M16 9 v13 M11 13 l5-4 5 4" fill="none" stroke={V.brass}
        strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="16" cy="24.5" r="1.5" fill={V.brass} />
    </svg>
  )
}

/** One destination in the column. */
function NavRow(
  { icon, label, badge, active, onClick, wide }: {
    icon: string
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
    width: '100%', padding: wide ? '7px 12px' : '7px 0',
    justifyContent: wide ? 'flex-start' : 'center',
    background: active ? V.active : hover ? V.hover : 'transparent',
    border: 'none',
    borderLeft: `2px solid ${active ? V.brass : 'transparent'}`,
    color: active ? V.ink : V.inkSoft,
    cursor: 'pointer', fontSize: 13, fontFamily: 'inherit', textAlign: 'left',
    transition: 'background .12s',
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
      <span style={{ fontSize: 14, width: 16, textAlign: 'center', color: active ? V.brass : V.inkFaint }}>
        {icon}
      </span>
      {wide ? <span style={{ flex: 1, fontFamily: DISPLAY, letterSpacing: .8 }}>{label}</span> : null}
      {wide && badge !== undefined && badge > 0
        ? <span style={{ fontSize: 11, color: V.brass, fontVariantNumeric: 'tabular-nums' }}>{badge}</span>
        : null}
    </button>
  )
}

/** A ruled section title. */
function Rule({ children }: { children: ReactNode }): ReactElement {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '14px 12px 6px' }}>
      <span style={{
        fontFamily: DISPLAY, fontSize: 10.5, letterSpacing: 2,
        color: V.inkFaint, textTransform: 'uppercase',
      }}>
        {children}
      </span>
      <span style={{ flex: 1, height: 1, background: V.rule }} />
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
      background: V.ground, color: V.ink,
      borderRight: `1px solid ${V.ruleStrong}`,
      fontSize: 12, overflow: 'hidden',
    }}>
      <div style={{
        display: 'flex', alignItems: 'center', gap: 10,
        padding: wide ? '14px 12px 12px' : '14px 0 12px',
        justifyContent: wide ? 'flex-start' : 'center',
        borderBottom: `1px solid ${V.rule}`,
      }}>
        <Crest size={wide ? 28 : 24} />
        {wide ? (
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontFamily: DISPLAY, fontSize: 15, letterSpacing: 1.5 }}>冒险者公会</div>
            <div style={{ fontSize: 10, color: V.inkFaint, marginTop: 1 }}>已发放 ◈ {purse}</div>
          </div>
        ) : null}
      </div>

      <div style={{ padding: wide ? '10px 12px 4px' : '10px 6px 4px' }}>
        <button
          type="button"
          onClick={startSession}
          title="新的对话"
          style={{
            width: '100%', padding: wide ? '7px 10px' : '7px 0',
            fontFamily: 'inherit', fontSize: 12, color: V.wax,
            background: 'transparent', border: `1px solid ${V.ruleStrong}`,
            borderRadius: 3, cursor: 'pointer',
          }}
        >
          {wide ? '✦ 新的对话' : '✦'}
        </button>
      </div>

      <Rule>{wide ? '公会' : '·'}</Rule>
      <NavRow icon="◈" label="悬赏栏" badge={open + review} active={view === 'board'} wide={wide} onClick={() => go('board')} />
      <NavRow icon="⚔" label="冒险者名册" badge={board?.adventurers.length} active={view === 'roster'} wide={wide} onClick={() => go('roster')} />

      {/* The shipped workspace/session browser, rehosted. It draws its own
          section header, so the guild does NOT add one — two headings over one
          list reads as a bug. Its copy is renamed through the locale layer
          instead, in `index.tsx`. */}
      <div
        style={{ flex: 1, overflowY: 'auto', minHeight: 0 }}
        // Picking a session means leaving the guild pages, otherwise the
        // conversation it selects would stay hidden behind them.
        onClickCapture={() => show(undefined)}
      >
        {renderSlot('sidebar.workspaces', { wide, expandSidebar: () => {} } as never)}
      </div>

      <div style={{ borderTop: `1px solid ${V.rule}`, padding: 6 }}>
        {renderSlot('sidebar.settings', { wide } as never)}
      </div>
    </div>
  )
}
