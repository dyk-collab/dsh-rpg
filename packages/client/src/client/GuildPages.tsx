/**
 * The guild's main-area pages: the board and the register.
 *
 * They render on `shell.overlay` — the frame-wide additive layer — positioned
 * to start where the navigation column ends. That is deliberate rather than
 * lazy: the app's main area is the single-occupant `conversation` seat, and
 * taking it would delete the chat surface outright. Covering it instead lets
 * the sidebar switch between guild pages and the conversation by simply
 * clearing the current view.
 *
 * @module dsh-rpg-client/client/GuildPages
 */

import { useState, type CSSProperties, type ReactElement, type ReactNode } from 'react'
import { call, type Adventurer, type Quest, type QuestStatus } from './api.ts'
import { act, openForm, refresh, show, useHall } from './store.ts'
import { DISPLAY } from './theme.ts'

/** Alias-token shorthands; every value follows the guild theme layer. */
const V = {
  ground: 'var(--dsw-alias-bg-layer-1)',
  paper: 'var(--dsw-alias-bg-layer-2)',
  rule: 'var(--dsw-alias-border-l1)',
  ruleStrong: 'var(--dsw-alias-border-l2)',
  ink: 'var(--dsw-alias-label-primary)',
  inkSoft: 'var(--dsw-alias-label-secondary)',
  inkFaint: 'var(--dsw-alias-label-tertiary)',
  brass: 'var(--dsw-alias-state-warn-primary)',
  wax: 'var(--dsw-alias-state-error-primary)',
  moss: 'var(--dsw-alias-state-success-primary)',
  steel: 'var(--dsw-alias-state-business-primary)',
  hover: 'var(--dsw-alias-interactive-bg-hover)',
}

/** The lanes the board is dealt into, in the order a quest travels them. */
const LANES: readonly { status: QuestStatus; title: string; tone: string }[] = [
  { status: 'open', title: '待领', tone: V.brass },
  { status: 'assigned', title: '已委派', tone: V.steel },
  { status: 'active', title: '远征中', tone: V.moss },
  { status: 'review', title: '待验收', tone: V.wax },
  { status: 'done', title: '已结案', tone: V.inkFaint },
]

/** A rank read from the purse. Derived — the ledger is the authority on gold. */
export function rankOf(gold: number): { name: string; mark: string } {
  if (gold >= 5000) return { name: '传说', mark: '★' }
  if (gold >= 2000) return { name: '金牌', mark: '◆' }
  if (gold >= 800) return { name: '银牌', mark: '◇' }
  if (gold >= 200) return { name: '铜牌', mark: '▲' }
  return { name: '见习', mark: '·' }
}

const field: CSSProperties = {
  width: '100%', padding: '5px 8px', fontSize: 12, fontFamily: 'inherit',
  color: V.ink, background: V.ground, border: `1px solid ${V.rule}`,
  borderRadius: 3, boxSizing: 'border-box',
}

/** The guild's only button shape: a brass-rimmed plate. */
export function Act(
  { children, onClick, tone, disabled, title, wide }: {
    children: ReactNode
    onClick: () => void
    tone?: string | undefined
    disabled?: boolean | undefined
    title?: string | undefined
    wide?: boolean | undefined
  },
): ReactElement {
  const [hover, setHover] = useState(false)
  const off = disabled === true
  return (
    <button
      type="button"
      title={title}
      disabled={off}
      onClick={onClick}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      style={{
        padding: wide === true ? '7px 12px' : '4px 10px',
        width: wide === true ? '100%' : undefined,
        fontSize: 12, fontFamily: 'inherit', letterSpacing: .3,
        color: off ? V.inkFaint : tone ?? V.inkSoft,
        background: hover && !off ? V.hover : 'transparent',
        border: `1px solid ${off ? V.rule : V.ruleStrong}`,
        borderRadius: 3,
        cursor: off ? 'not-allowed' : 'pointer',
        transition: 'background .12s',
      }}
    >
      {children}
    </button>
  )
}

/** A page heading with a ruled line running out of it. */
function PageHead({ title, sub, action }: { title: string; sub: string; action?: ReactNode }): ReactElement {
  return (
    <div style={{
      display: 'flex', alignItems: 'flex-end', gap: 14,
      padding: '22px 26px 14px', borderBottom: `1px solid ${V.ruleStrong}`,
    }}>
      <div style={{ flex: 1 }}>
        <div style={{ fontFamily: DISPLAY, fontSize: 24, letterSpacing: 2, color: V.ink }}>{title}</div>
        <div style={{ fontSize: 12, color: V.inkFaint, marginTop: 4 }}>{sub}</div>
      </div>
      {action}
    </div>
  )
}

/** One bill pinned in a lane. */
function Bill({ quest, roster }: { quest: Quest; roster: readonly Adventurer[] }): ReactElement {
  const [feedback, setFeedback] = useState('')
  const [pick, setPick] = useState('')
  const who = roster.find(entry => entry.id === quest.adventurerId)
  const settled = quest.status === 'done' || quest.status === 'failed'

  return (
    <div style={{
      background: V.paper,
      border: `1px solid ${V.rule}`,
      borderRadius: 3,
      padding: '11px 12px',
      marginBottom: 9,
      opacity: settled ? .62 : 1,
      boxShadow: settled ? 'none' : '0 1px 2px rgba(0,0,0,.10)',
    }}>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
        <span style={{ flex: 1, fontFamily: DISPLAY, fontSize: 14.5, lineHeight: 1.35, color: V.ink }}>
          {quest.title}
        </span>
        <span style={{ fontSize: 12, color: V.brass, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
          ◈ {quest.bounty}
        </span>
      </div>

      <div style={{ fontSize: 11, color: V.inkFaint, marginTop: 5, lineHeight: 1.5 }}>
        {who?.name ?? '尚无人接'}
        {quest.reworkCount > 0 ? ` · 返工 ${quest.reworkCount}` : ''}
      </div>

      <div style={{
        fontSize: 11, color: V.inkSoft, marginTop: 7, lineHeight: 1.6,
        maxHeight: 44, overflow: 'hidden',
      }}>
        {quest.brief}
      </div>

      {settled ? null : (
        <div style={{ display: 'grid', gap: 6, marginTop: 10 }}>
          {quest.status === 'open' ? (
            <div style={{ display: 'flex', gap: 6 }}>
              <select value={pick} onChange={e => setPick(e.target.value)} style={{ ...field, flex: 1 }}>
                <option value="">委派给…</option>
                {roster.filter(entry => entry.unusable === undefined).map(entry => (
                  <option key={entry.id} value={entry.id}>{entry.name}</option>
                ))}
              </select>
              <Act
                disabled={pick === ''}
                onClick={() => void act(() => call('quest.assign', { questId: quest.id, adventurerId: pick }))}
              >
                委派
              </Act>
            </div>
          ) : null}

          {quest.status === 'assigned' ? (
            <Act wide tone={V.wax} onClick={() => void act(() => call('quest.setOut', { questId: quest.id }))}>
              ⚔ 启程
            </Act>
          ) : null}

          {quest.status === 'review' ? (
            <>
              <input
                value={feedback}
                placeholder="评审意见…"
                onChange={e => setFeedback(e.target.value)}
                style={field}
              />
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <Act
                  disabled={feedback === ''}
                  title="只入卷宗，永远不会送到他眼前"
                  onClick={() => void act(() => call('quest.note', { questId: quest.id, body: feedback }))}
                >
                  批注
                </Act>
                {/* Ordinary user feedback — no bounty, no "sent back", nothing
                    that tells him he is inside a game. */}
                <Act
                  disabled={feedback === ''}
                  title="送回给他继续做，上下文完整保留"
                  onClick={() => void act(() => call('quest.sendBack', { questId: quest.id, body: feedback }))}
                >
                  打回
                </Act>
                <Act tone={V.wax} onClick={() => void act(() => call('quest.accept', { questId: quest.id }))}>
                  ⬤ 验收发赏
                </Act>
              </div>
            </>
          ) : (
            <Act onClick={() => void act(() => call('quest.fail', { questId: quest.id }))}>了结</Act>
          )}
        </div>
      )}
    </div>
  )
}

/** The posting desk, folded away until wanted. */
function PostBill({ continents }: { continents: readonly { id: string; title: string }[] }): ReactElement {
  const [open, setOpen] = useState(false)
  const [title, setTitle] = useState('')
  const [brief, setBrief] = useState('')
  const [bounty, setBounty] = useState('100')
  const [where, setWhere] = useState(continents[0]?.id ?? '')

  if (!open) return <Act tone={V.brass} onClick={() => setOpen(true)}>✎ 张贴新悬赏</Act>

  return (
    <div style={{
      position: 'absolute', top: 64, right: 26, width: 380, zIndex: 3,
      background: V.paper, border: `1px dashed ${V.ruleStrong}`,
      borderRadius: 3, padding: 14, display: 'grid', gap: 8,
      boxShadow: '0 12px 32px rgba(0,0,0,.24)',
    }}>
      <div style={{ fontFamily: DISPLAY, fontSize: 14, color: V.ink }}>张贴新悬赏</div>
      <input value={title} placeholder="悬赏标题" onChange={e => setTitle(e.target.value)} style={field} />
      <textarea
        value={brief}
        placeholder="委托详情 —— 唯一会送到冒险家眼前的文字"
        onChange={e => setBrief(e.target.value)}
        rows={4}
        style={{ ...field, resize: 'vertical' }}
      />
      <div style={{ display: 'flex', gap: 6 }}>
        <input value={bounty} onChange={e => setBounty(e.target.value)} style={{ ...field, width: 84 }} />
        <select value={where} onChange={e => setWhere(e.target.value)} style={{ ...field, flex: 1 }}>
          {continents.map(c => <option key={c.id} value={c.id}>{c.title}</option>)}
        </select>
      </div>
      <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end' }}>
        <Act onClick={() => setOpen(false)}>作罢</Act>
        <Act
          tone={V.wax}
          disabled={title === '' || brief === '' || where === ''}
          onClick={() => void act(async () => {
            await call('quest.post', { title, brief, bounty: Number(bounty), workspaceId: where })
            setTitle('')
            setBrief('')
            setOpen(false)
          })}
        >
          张贴
        </Act>
      </div>
    </div>
  )
}

/** The board, dealt into one lane per state. */
function BoardPage(): ReactElement {
  const { board } = useHall()
  const quests = board?.quests ?? []
  const roster = board?.adventurers ?? []
  const live = quests.filter(q => q.status !== 'done' && q.status !== 'failed').length

  return (
    <>
      <PageHead
        title="悬赏栏"
        sub={`${live} 张在册 · 共 ${quests.length} 张`}
        action={board === undefined ? null : <PostBill continents={board.continents} />}
      />
      <div style={{ flex: 1, overflowX: 'auto', overflowY: 'hidden', padding: '16px 26px 22px' }}>
        <div style={{ display: 'flex', gap: 16, height: '100%', minWidth: 'min-content' }}>
          {LANES.map(lane => {
            // `failed` shares the closed lane with `done`: both are settled, and
            // a lane per terminal state would be two mostly-empty columns.
            const inLane = quests.filter(q => lane.status === 'done'
              ? q.status === 'done' || q.status === 'failed'
              : q.status === lane.status)
            return (
              <div key={lane.status} style={{
                width: 300, minWidth: 300, display: 'flex', flexDirection: 'column',
                background: 'var(--dsw-alias-bg-layer-1)',
                border: `1px solid ${V.rule}`, borderTop: `2px solid ${lane.tone}`,
                borderRadius: 3,
              }}>
                <div style={{
                  display: 'flex', alignItems: 'baseline', gap: 8,
                  padding: '10px 12px', borderBottom: `1px solid ${V.rule}`,
                }}>
                  <span style={{ fontFamily: DISPLAY, fontSize: 13, letterSpacing: 1.5, color: lane.tone }}>
                    {lane.title}
                  </span>
                  <span style={{ fontSize: 11, color: V.inkFaint }}>{inLane.length}</span>
                </div>
                <div style={{ flex: 1, overflowY: 'auto', padding: 10 }}>
                  {inLane.length === 0
                    ? <div style={{ fontSize: 11, color: V.inkFaint, padding: '6px 2px' }}>空</div>
                    : inLane.map(quest => <Bill key={quest.id} quest={quest} roster={roster} />)}
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </>
  )
}

/** One adventurer's card in the register. */
function MemberCard({ who }: { who: Adventurer }): ReactElement {
  const rank = rankOf(who.gold)
  return (
    <div style={{
      background: V.paper, border: `1px solid ${V.rule}`, borderRadius: 3,
      padding: 14, display: 'flex', flexDirection: 'column', gap: 8,
    }}>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
        <span style={{ color: V.brass, fontSize: 13 }}>{rank.mark}</span>
        <span style={{ flex: 1, fontFamily: DISPLAY, fontSize: 17, color: V.ink }}>{who.name}</span>
        <span style={{ fontSize: 12, color: V.brass, fontVariantNumeric: 'tabular-nums' }}>
          ◈ {who.gold}
        </span>
      </div>
      <div style={{ fontSize: 11, color: V.inkFaint }}>
        {rank.name} · {who.model.model}
      </div>
      {who.description === undefined ? null
        : <div style={{ fontSize: 12, color: V.inkSoft, lineHeight: 1.6 }}>{who.description}</div>}
      <div style={{ display: 'flex', gap: 14, fontSize: 11, color: V.inkFaint }}>
        <span>{who.completed} 胜</span>
        <span>{who.failed} 负</span>
        {who.inProgress > 0 ? <span style={{ color: V.moss }}>远征中 {who.inProgress}</span> : null}
      </div>

      {who.unusable === undefined ? null
        : <div style={{ fontSize: 11, color: V.wax, lineHeight: 1.6 }}>⚠ {who.unusable}</div>}
      {who.pendingRestart === undefined ? null
        : <div style={{ fontSize: 11, color: V.brass, lineHeight: 1.6 }}>⟳ {who.pendingRestart}</div>}
      {who.handEdited
        ? <div style={{ fontSize: 11, color: V.inkFaint }}>✎ 组装由你手工管理</div>
        : null}

      <div style={{ display: 'flex', gap: 6, marginTop: 'auto', paddingTop: 4 }}>
        <Act
          disabled={who.handEdited}
          title={who.handEdited ? '组装已被手工接管' : undefined}
          onClick={() => void openForm({ kind: 'edit', id: who.id })}
        >
          调整
        </Act>
        <Act
          disabled={who.inProgress > 0}
          title={who.inProgress > 0 ? '他还在远征中' : undefined}
          onClick={() => void act(() => call('adventurer.dismiss', { id: who.id }))}
        >
          除名
        </Act>
      </div>
    </div>
  )
}

/** The register: every adventurer, and the door to recruiting one. */
function RosterPage(): ReactElement {
  const { board } = useHall()
  const roster = board?.adventurers ?? []
  const purse = roster.reduce((sum, who) => sum + who.gold, 0)

  return (
    <>
      <PageHead
        title="冒险者名册"
        sub={`${roster.length} 人在册 · 累计发放 ◈ ${purse}`}
        action={<Act tone={V.wax} onClick={() => void openForm({ kind: 'recruit' })}>✦ 招募冒险家</Act>}
      />
      <div style={{ flex: 1, overflowY: 'auto', padding: '18px 26px 26px' }}>
        {roster.length === 0 ? (
          <div style={{
            border: `1px dashed ${V.ruleStrong}`, borderRadius: 3,
            padding: '48px 20px', textAlign: 'center', color: V.inkFaint,
          }}>
            <div style={{ fontFamily: DISPLAY, fontSize: 16, marginBottom: 8, color: V.inkSoft }}>
              名册上还没有人
            </div>
            <div style={{ fontSize: 12, marginBottom: 16 }}>
              招募一位冒险家，给他人设、技能与模型，他就能接下悬赏。
            </div>
            <Act tone={V.wax} onClick={() => void openForm({ kind: 'recruit' })}>✦ 招募第一位</Act>
          </div>
        ) : (
          <div style={{
            display: 'grid', gap: 14,
            gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))',
          }}>
            {roster.map(who => <MemberCard key={who.id} who={who} />)}
          </div>
        )}
      </div>
    </>
  )
}

/** The guild page currently filling the main area, if any. */
export function GuildPage(): ReactElement | null {
  const { view, railWidth, busy, error } = useHall()
  if (view === undefined) return null

  return (
    <div style={{
      position: 'fixed', top: 0, right: 0, bottom: 0, left: railWidth,
      // The overlay layer is click-through; an entry opts back in for itself.
      pointerEvents: 'auto',
      background: V.ground, color: V.ink,
      display: 'flex', flexDirection: 'column',
      fontSize: 13,
    }}>
      {error === undefined ? null : (
        <div style={{
          padding: '10px 26px', fontSize: 12, lineHeight: 1.6,
          color: V.wax, borderBottom: `1px solid ${V.rule}`,
        }}>
          {error}
        </div>
      )}
      {busy ? (
        <div style={{
          position: 'absolute', top: 0, left: 0, right: 0, height: 2,
          background: V.brass, opacity: .7,
        }} />
      ) : null}

      {view === 'board' ? <BoardPage /> : <RosterPage />}

      <div style={{
        padding: '8px 26px', borderTop: `1px solid ${V.rule}`,
        fontSize: 11, color: V.inkFaint, display: 'flex', gap: 12,
      }}>
        <span style={{ flex: 1 }}>公会账目由账本结算，等级由金币推得。</span>
        <button
          type="button"
          onClick={() => void refresh()}
          style={{ background: 'none', border: 'none', color: V.inkFaint, cursor: 'pointer', fontSize: 11 }}
        >
          刷新
        </button>
        <button
          type="button"
          onClick={() => show(undefined)}
          style={{ background: 'none', border: 'none', color: V.inkFaint, cursor: 'pointer', fontSize: 11 }}
        >
          回到对话
        </button>
      </div>
    </div>
  )
}
