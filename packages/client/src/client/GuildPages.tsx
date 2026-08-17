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
 * The board is laid out as a bounty board is read: a rail of states down the
 * left, a wall of posters in the middle, and the one you have taken down open
 * on the right. That third region is not decoration — reviewing a delivery
 * needs a feedback field and three distinct verdicts, and those never fit
 * inside a poster without turning every card into a form.
 *
 * All ornament comes from ./rpg.tsx so the pages, the rail and the
 * in-conversation bill speak one language.
 *
 * @module dsh-rpg-client/client/GuildPages
 */

import { useState, type CSSProperties, type ReactElement, type ReactNode } from 'react'
import { call, type Adventurer, type Board, type Quest } from './api.ts'
import { act, openForm, refresh, show, useHall } from './store.ts'
import { BRUSH, FANTASY, HAND, TITLE } from './theme.ts'
import {
  agedPaper, BillIcon, BOARD_FACE, BOARD_FRAME, C, Coin, Corners, Cta, FIELD_WELL,
  FINE_GRAIN, Fleuron, frame, Gold, GradeMeter, Hud, IconTile, InkStamp, Lozenge,
  MagicSeal, Motes, PAPER_CARD, Pin, QuillIcon, RankBar, RefreshIcon, RewardTile,
  RpgFx, ASSETS, Scrollwork, Scene, Seal, SectionHead, SpeechIcon, StampIcon,
  SwordsIcon, tilt, TitlePlaque, VIGNETTE, WaxRibbon, deckle, type HudItem,
} from './rpg.tsx'

/** Which slice of the board the rail is showing. */
type FilterKey = 'all' | 'open' | 'assigned' | 'active' | 'review' | 'settled'

/**
 * The rail's entries. `settled` folds `done` and `failed` together: both are
 * over, and a lane each would be two mostly-empty columns.
 */
const FILTERS: readonly { key: FilterKey; title: string; match: (quest: Quest) => boolean }[] = [
  { key: 'all', title: '全部', match: () => true },
  { key: 'open', title: '待领', match: q => q.status === 'open' },
  { key: 'assigned', title: '已委派', match: q => q.status === 'assigned' },
  { key: 'active', title: '远征中', match: q => q.status === 'active' },
  { key: 'review', title: '待验收', match: q => q.status === 'review' },
  { key: 'settled', title: '已结案', match: q => q.status === 'done' || q.status === 'failed' },
]

/** How each state reads on a poster and in the detail panel. */
const STATE: Record<string, { label: string; tone: string }> = {
  open: { label: '待领', tone: C.gold },
  assigned: { label: '已委派', tone: C.steel },
  active: { label: '远征中', tone: C.moss },
  review: { label: '待验收', tone: C.wax },
  done: { label: '已结案', tone: C.inkFaint },
  failed: { label: '折戟', tone: C.inkFaint },
}

/** A rank read from the purse. Derived — the ledger is the authority on gold.
 * `metal` is the medallion's face: literal gradients, because bronze is bronze
 * under any lamp. */
export function rankOf(gold: number): { name: string; mark: string; metal: string } {
  if (gold >= 5000) return { name: '传说', mark: '★', metal: 'radial-gradient(circle at 35% 30%, #e8c96a, #9a2f26 70%)' }
  if (gold >= 2000) return { name: '金牌', mark: '◆', metal: 'radial-gradient(circle at 35% 30%, #f0d488, #9a7414 75%)' }
  if (gold >= 800) return { name: '银牌', mark: '◇', metal: 'radial-gradient(circle at 35% 30%, #e8e4da, #8a8a84 75%)' }
  if (gold >= 200) return { name: '铜牌', mark: '▲', metal: 'radial-gradient(circle at 35% 30%, #d8a878, #7a4a24 75%)' }
  return { name: '见习', mark: '·', metal: 'radial-gradient(circle at 35% 30%, #b0aca2, #55524a 75%)' }
}

const field: CSSProperties = {
  ...FIELD_WELL,
  width: '100%', padding: '6px 9px', fontSize: 12, boxSizing: 'border-box',
}

/**
 * The guild's secondary button: an engraved plate with a gilt keyline. The
 * loud decision on any surface belongs to `Cta` from ./rpg.tsx — these are
 * the alternatives standing beside it, so they stay quiet on purpose.
 */
export function Act(
  { children, onClick, tone, disabled, title, wide, seal }: {
    children: ReactNode
    onClick: () => void
    tone?: string | undefined
    disabled?: boolean | undefined
    title?: string | undefined
    wide?: boolean | undefined
    seal?: boolean | undefined
  },
): ReactElement {
  const [hover, setHover] = useState(false)
  const [pressed, setPressed] = useState(false)
  const off = disabled === true
  const lit = hover && !off
  const waxen = seal === true
  return (
    <button
      type="button"
      title={title}
      disabled={off}
      onClick={onClick}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => { setHover(false); setPressed(false) }}
      onMouseDown={() => setPressed(true)}
      onMouseUp={() => setPressed(false)}
      style={{
        transform: pressed && !off ? 'translateY(1px)' : undefined,
        padding: wide === true ? '8px 12px' : '5px 12px',
        width: wide === true ? '100%' : undefined,
        fontSize: 12.5, fontFamily: BRUSH, letterSpacing: 2,
        color: waxen ? '#f6ecd8' : off ? C.inkFaint : tone ?? C.inkSoft,
        background: waxen
          ? (off ? 'rgba(140,47,38,.4)' : lit ? '#a3382c' : C.wax)
          : lit ? C.hover : 'transparent',
        border: `1px solid ${waxen ? 'rgba(0,0,0,.45)' : off ? C.rule : C.ruleStrong}`,
        outline: `1px solid ${waxen ? 'rgba(255,255,255,.16)' : off ? 'transparent' : C.rule}`,
        outlineOffset: -3,
        borderRadius: 2,
        boxShadow: waxen && !off
          ? 'inset 0 1px 0 rgba(255,255,255,.2), 0 2px 4px rgba(0,0,0,.4)'
          : lit ? '0 0 9px rgba(233,205,125,.3)' : 'none',
        textShadow: waxen ? '0 1px 1px rgba(0,0,0,.45)' : 'none',
        cursor: off ? 'not-allowed' : 'pointer',
        transition: 'background .12s, box-shadow .15s',
      }}
    >
      {children}
    </button>
  )
}

/**
 * The chrome every guild page wears: readings on the left, the page's plaque
 * in the middle, utilities on the right. The readings are all derived on the
 * spot — the guild stores no totals (CLAUDE.md §5).
 */
function TopBar({ title, items }: { title: string; items: readonly HudItem[] }): ReactElement {
  return (
    <div style={{
      display: 'flex', alignItems: 'center', gap: 16,
      padding: '14px 22px 12px', flex: 'none',
    }}>
      <div style={{ flex: 1, minWidth: 0, display: 'flex' }}>
        <Hud items={items} />
      </div>
      <TitlePlaque>{title}</TitlePlaque>
      <div style={{ flex: 1, minWidth: 0, display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
        <IconTile icon={<RefreshIcon />} title="刷新" onClick={() => void refresh()} />
        <IconTile icon={<SpeechIcon />} title="回到对话" onClick={() => show(undefined)} />
      </div>
    </div>
  )
}

/** One state in the board's left rail: a carved plate, gilt-lit when chosen. */
function RailRow(
  { title, count, active, onClick }: {
    title: string; count: number; active: boolean; onClick: () => void
  },
): ReactElement {
  const [hover, setHover] = useState(false)
  return (
    <button
      type="button"
      onClick={onClick}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      style={{
        display: 'flex', alignItems: 'center', gap: 9,
        width: '100%', padding: '9px 11px', textAlign: 'left',
        fontFamily: BRUSH, fontSize: 13.5, letterSpacing: 2.5,
        color: active ? C.gold : hover ? C.ink : C.inkSoft,
        background: active
          ? 'linear-gradient(90deg, rgba(217,178,58,.20), rgba(217,178,58,.05))'
          : hover ? C.hover : 'transparent',
        border: `1px solid ${active ? C.goldDim : 'transparent'}`,
        borderRadius: 2,
        boxShadow: active ? 'inset 0 0 12px rgba(233,205,125,.16), 0 1px 4px rgba(0,0,0,.3)' : 'none',
        cursor: 'pointer',
        transition: 'background .12s, color .12s',
      }}
    >
      <Lozenge size={7} filled={active} tone={active ? C.gold : C.inkFaint} />
      <span style={{ flex: 1 }}>{title}</span>
      <span style={{
        fontFamily: FANTASY, fontSize: 12, fontVariantNumeric: 'tabular-nums',
        color: active ? C.gold : C.inkFaint,
      }}>
        {count}
      </span>
    </button>
  )
}

/**
 * One poster nailed to the board: pinned, tilted, torn at the foot, sealed at
 * the bottom edge. Hovering straightens it — reaching for a bill lifts it off
 * the nail a little. The rise-in stagger lives on an outer wrapper so its
 * transform animation cannot fight the tilt.
 */
function Poster(
  { quest, where, selected, onSelect, index }: {
    quest: Quest; where: string; selected: boolean; onSelect: () => void; index: number
  },
): ReactElement {
  const [held, setHeld] = useState(false)
  const settled = quest.status === 'done' || quest.status === 'failed'
  const state = STATE[quest.status] ?? { label: quest.status, tone: C.inkFaint }

  // A masked sheet cannot carry a box-shadow — the mask clips it — so depth,
  // hover lift and the selected rim all become stacked drop-shadows on this
  // wrapper, which follow the torn silhouette instead of a rectangle.
  const lift = selected
    ? `drop-shadow(0 0 1px ${C.gold}) drop-shadow(0 0 1px ${C.gold})`
      + ' drop-shadow(0 0 14px rgba(233,205,125,.55)) drop-shadow(0 10px 18px rgba(0,0,0,.55))'
    : held
      ? 'drop-shadow(0 6px 12px rgba(0,0,0,.5)) drop-shadow(0 14px 24px rgba(0,0,0,.3))'
      : 'drop-shadow(0 1px 2px rgba(0,0,0,.4)) drop-shadow(0 7px 14px rgba(0,0,0,.28))'

  return (
    <div style={{ animation: `rpg-rise .34s ease-out ${Math.min(index, 11) * 45}ms backwards` }}>
      <button
        type="button"
        onClick={onSelect}
        onMouseEnter={() => setHeld(true)}
        onMouseLeave={() => setHeld(false)}
        style={{
          position: 'relative',
          display: 'block', width: '100%', padding: 0, border: 'none',
          background: 'none', textAlign: 'left', cursor: 'pointer',
          filter: settled ? `saturate(.72) ${lift}` : lift,
          transform: settled ? 'none' : held || selected ? 'rotate(0deg) translateY(-3px)' : tilt(quest.id),
          transition: 'transform .18s ease, filter .18s ease',
        }}
      >
      <div
        style={{
          ...PAPER_CARD,
          backgroundImage: agedPaper(quest.id),
          position: 'relative',
          padding: '15px 13px 17px',
          opacity: settled ? .72 : 1,
          // The torn rim. `100% 100%` stretches one mask over whatever height
          // the bill ends up at; the noise stretches with it, which is what a
          // real tear does anyway.
          WebkitMaskImage: deckle(quest.id),
          maskImage: deckle(quest.id),
          WebkitMaskSize: '100% 100%',
          maskSize: '100% 100%',
        }}
      >
        {/* A settled bill is defaced by its verdict, not annotated with it. */}
        {settled ? (
          // Low on the sheet rather than centred: multiply ink over the dark
          // painting goes muddy, so the ring is placed to straddle the art's
          // bottom edge and land mostly on paper, where it reads.
          <span style={{
            position: 'absolute', top: '56%', left: '52%',
            transform: 'translate(-50%, -50%)', zIndex: 2,
          }}>
            <MagicSeal
              char={quest.status === 'done' ? '验' : '废'}
              size={112}
              tone={quest.status === 'done' ? '#a3302a' : '#5f5a4e'}
            />
          </span>
        ) : null}

        {/* The picked poster carries a lit bead, exactly like the reference's
            tracked bounty — the grid can be scanned for it at a glance. */}
        {selected ? (
          <span aria-hidden style={{
            position: 'absolute', top: -7, right: -7,
            width: 18, height: 18, borderRadius: '50%',
            background: 'radial-gradient(circle at 40% 35%, #f4e0a6, #c9a227 60%, #6b5018)',
            boxShadow: '0 0 12px rgba(233,205,125,.85)',
            animation: 'rpg-beacon 1.9s ease-in-out infinite',
          }} />
        ) : null}

        <div style={{
          fontFamily: HAND, fontSize: 17, lineHeight: 1.3,
          color: C.paperInk, marginBottom: 9, minHeight: 44,
          display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden',
        }}>
          {quest.title}
        </div>

        <Scene id={quest.id} height={70} />

        <div style={{ marginTop: 9 }}>
          <GradeMeter bounty={quest.bounty} label={false} />
        </div>

        <div style={{
          display: 'flex', alignItems: 'center', gap: 5,
          fontSize: 11, color: C.paperSoft, marginTop: 8,
          overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis',
        }}>
          <span style={{ color: C.goldDeep, display: 'inline-flex', flex: 'none' }}><BillIcon size={11} /></span>
          {where}
        </div>

        <div style={{
          display: 'flex', alignItems: 'center', gap: 8,
          marginTop: 7, paddingTop: 7, borderTop: '1px solid rgba(96,66,22,.28)',
        }}>
          <Gold amount={quest.bounty} size={13} />
          <span style={{ flex: 1 }} />
          {/* No small seal here any more — the arcane chop across the bill is
              the verdict, and a second mark repeating it was just clutter. */}
          <span style={{ fontSize: 10.5, letterSpacing: 1, color: state.tone, whiteSpace: 'nowrap' }}>
            {state.label}
          </span>
        </div>

        {quest.status === 'review' ? (
          <span style={{ position: 'absolute', top: 40, right: 10 }}>
            <InkStamp char="验" size={28} />
          </span>
        ) : null}
      </div>

      {/* Outside the sheet's mask on purpose: both of these overhang its torn
          rim, and a mask would shave them off at the paper's edge. */}
      {settled ? null : <Pin />}
      {settled ? null : <WaxRibbon glyph={quest.status === 'review' ? '验' : '✶'} />}
      </button>
    </div>
  )
}

/** The blank sheet at the end of the wall: the way to post a new bounty. */
function PostTile({ onClick }: { onClick: () => void }): ReactElement {
  const [hover, setHover] = useState(false)
  return (
    <button
      type="button"
      onClick={onClick}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      style={{
        position: 'relative',
        display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
        gap: 10, minHeight: 200, width: '100%', padding: 16,
        background: hover ? 'rgba(217,178,58,.07)' : 'transparent',
        border: `1px dashed ${hover ? C.gold : C.ruleStrong}`,
        borderRadius: 2,
        color: hover ? C.gold : C.inkFaint,
        cursor: 'pointer',
        transition: 'background .14s, border-color .14s, color .14s',
      }}
    >
      <Corners size={16} />
      <QuillIcon size={26} />
      <span style={{ fontFamily: BRUSH, fontSize: 13.5, letterSpacing: 2.5 }}>张贴新悬赏</span>
    </button>
  )
}

/** One labelled row of the detail panel's dossier. */
function Row({ label, children }: { label: string; children: ReactNode }): ReactElement {
  return (
    <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, fontSize: 12 }}>
      <span style={{ color: C.inkFaint, letterSpacing: 1.5, flex: 'none' }}>{label}</span>
      <span style={{ flex: 1, minWidth: 0, color: C.inkSoft, textAlign: 'right' }}>{children}</span>
    </div>
  )
}

/**
 * The bill taken down off the wall: everything known about one quest, and the
 * acts available on it. The verdict controls live here rather than on the
 * poster because reviewing needs room to write.
 */
function Detail({ quest, board }: { quest: Quest | undefined; board: Board }): ReactElement {
  const [feedback, setFeedback] = useState('')
  const [pick, setPick] = useState('')

  if (quest === undefined) {
    return (
      <div style={{
        position: 'relative',
        display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
        gap: 12, height: '100%', padding: 24, textAlign: 'center',
        background: `linear-gradient(180deg, ${C.panel}, ${C.panelDeep})`,
        ...frame({ weight: 'heavy' }),
      }}>
        <Corners />
        <Lozenge size={14} tone={C.goldDim} />
        <div style={{ fontFamily: TITLE, fontSize: 17, letterSpacing: 3, color: C.inkSoft }}>
          板上无单
        </div>
        <div style={{ fontSize: 12, color: C.inkFaint, lineHeight: 1.7, maxWidth: 210 }}>
          从墙上取下一张悬赏，它的详情、赏金与可行的处置都会出现在这里。
        </div>
      </div>
    )
  }

  const who = board.adventurers.find(entry => entry.id === quest.adventurerId)
  const where = board.continents.find(entry => entry.id === quest.workspaceId)
  const state = STATE[quest.status] ?? { label: quest.status, tone: C.inkFaint }
  const settled = quest.status === 'done' || quest.status === 'failed'

  return (
    <div style={{
      position: 'relative', height: '100%',
      display: 'flex', flexDirection: 'column',
      background: `linear-gradient(180deg, ${C.panel}, ${C.panelDeep})`,
      ...frame({ weight: 'heavy' }),
    }}>
      <Corners />
      <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: '18px 18px 4px' }}>
        <div style={{
          fontFamily: TITLE, fontSize: 21, letterSpacing: 4, textIndent: 4,
          lineHeight: 1.4, textAlign: 'center', color: C.gold,
          textShadow: '0 1px 2px rgba(0,0,0,.55)',
        }}>
          {quest.title}
        </div>
        <div style={{ padding: '10px 0 14px' }}><Scrollwork /></div>

        <div style={{ position: 'relative' }}>
          <Scene id={quest.id} height={126} />
          {settled ? (
            <span style={{
              position: 'absolute', top: '50%', left: '50%',
              transform: 'translate(-50%, -50%)',
            }}>
              <MagicSeal
                char={quest.status === 'done' ? '验' : '废'}
                size={104}
                tilt={-11}
                tone={quest.status === 'done' ? '#c4443a' : '#8b8578'}
              />
            </span>
          ) : null}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10, margin: '14px 0 4px' }}>
          <GradeMeter bounty={quest.bounty} />
          <span style={{ flex: 1 }} />
          <span style={{ fontSize: 11.5, letterSpacing: 1.5, color: state.tone }}>{state.label}</span>
        </div>

        <div style={{ margin: '16px 0 8px' }}><SectionHead>委托详情</SectionHead></div>
        {/* The one field that reaches the model — shown in full, never elided. */}
        <div style={{
          fontSize: 12.5, lineHeight: 1.85, color: C.inkSoft,
          whiteSpace: 'pre-wrap', wordBreak: 'break-word',
        }}>
          {quest.brief}
        </div>

        <div style={{ margin: '16px 0 8px' }}><SectionHead>卷宗</SectionHead></div>
        <div style={{ display: 'grid', gap: 6 }}>
          <Row label="大陆">{where?.title ?? quest.workspaceId}</Row>
          <Row label="冒险家">{who?.name ?? '尚无人接'}</Row>
          {quest.reworkCount > 0 ? <Row label="返工">{quest.reworkCount} 次</Row> : null}
        </div>

        <div style={{ margin: '16px 0 8px' }}><SectionHead>赏金</SectionHead></div>
        <div style={{ display: 'flex', gap: 8 }}>
          <RewardTile
            icon={<Coin size={17} />}
            value={String(quest.bounty)}
            note={settled ? (quest.status === 'done' ? '已入账本' : '未发放') : '验收后入账本'}
          />
        </div>
      </div>

      {/* Acts sit in a footer well so they never scroll out of reach. */}
      {settled ? null : (
        <div style={{
          flex: 'none', display: 'grid', gap: 8,
          padding: 14, borderTop: `1px solid ${C.rule}`,
          // The material, not a black wash: a fixed rgba() darkens the stone
          // palette into grey mud while looking right on the night one.
          background: C.panelDeep,
        }}>
          {quest.status === 'open' ? (
            <>
              <select value={pick} onChange={e => setPick(e.target.value)} style={field}>
                <option value="">委派给…</option>
                {board.adventurers.filter(entry => entry.unusable === undefined).map(entry => (
                  <option key={entry.id} value={entry.id}>{entry.name}</option>
                ))}
              </select>
              <Cta
                disabled={pick === ''}
                onClick={() => void act(() => call('quest.assign', { questId: quest.id, adventurerId: pick }))}
              >
                委 派
              </Cta>
            </>
          ) : null}

          {quest.status === 'assigned' ? (
            <Cta onClick={() => void act(() => call('quest.setOut', { questId: quest.id }))}>
              启 程
            </Cta>
          ) : null}

          {quest.status === 'review' ? (
            <>
              <textarea
                value={feedback}
                placeholder="评审意见…"
                rows={3}
                onChange={e => setFeedback(e.target.value)}
                style={{ ...field, resize: 'vertical', lineHeight: 1.6 }}
              />
              <div style={{ display: 'flex', gap: 8 }}>
                <Act
                  disabled={feedback === ''}
                  title="只入卷宗，永远不会送到他眼前"
                  onClick={() => void act(async () => {
                    await call('quest.note', { questId: quest.id, body: feedback })
                    setFeedback('')
                  })}
                >
                  批注
                </Act>
                {/* Ordinary user feedback — no bounty, no "sent back", nothing
                    that tells him he is inside a game. */}
                <Act
                  disabled={feedback === ''}
                  title="送回给他继续做，上下文完整保留"
                  onClick={() => void act(async () => {
                    await call('quest.sendBack', { questId: quest.id, body: feedback })
                    setFeedback('')
                  })}
                >
                  打回
                </Act>
              </div>
              {/* The only act that moves gold, and it is a click by the user —
                  nothing in the system may pay a bounty on its own (§3). */}
              <Cta
                tone={C.wax}
                onClick={() => void act(() => call('quest.accept', { questId: quest.id }))}
              >
                验收发赏
              </Cta>
            </>
          ) : null}

          <Act wide onClick={() => void act(() => call('quest.fail', { questId: quest.id }))}>了结此单</Act>
        </div>
      )}
    </div>
  )
}

/** The posting desk, unfolded as a writ over the board. */
function PostBill(
  { continents, onClose }: { continents: readonly { id: string; title: string }[]; onClose: () => void },
): ReactElement {
  const [title, setTitle] = useState('')
  const [brief, setBrief] = useState('')
  const [bounty, setBounty] = useState('100')
  const [where, setWhere] = useState(continents[0]?.id ?? '')

  return (
    <div
      onClick={onClose}
      style={{
        position: 'absolute', inset: 0, zIndex: 4,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        background: 'rgba(0,0,0,.55)',
        animation: 'rpg-rise .2s ease-out backwards',
      }}
    >
      <div
        onClick={e => e.stopPropagation()}
        style={{
          position: 'relative', width: 420, maxWidth: '90%',
          background: C.paper, backgroundImage: agedPaper('post-a-bill'),
          color: C.paperInk,
          border: '1px solid rgba(0,0,0,.5)',
          borderRadius: 2, padding: 20, display: 'grid', gap: 9,
          boxShadow: `inset 0 0 0 2px ${C.goldDim}, inset 0 0 0 3px rgba(0,0,0,.3), 0 18px 44px rgba(0,0,0,.6)`,
        }}
      >
        <Corners />
        <div style={{ display: 'flex', alignItems: 'center', gap: 9, marginBottom: 2 }}>
          <Seal size={20} glyph="✎" />
          <span style={{ fontFamily: HAND, fontSize: 22, letterSpacing: 2, color: C.paperInk }}>张贴新悬赏</span>
        </div>
        <input value={title} placeholder="悬赏标题" onChange={e => setTitle(e.target.value)} style={field} />
        <textarea
          value={brief}
          placeholder="委托详情 —— 唯一会送到冒险家眼前的文字"
          onChange={e => setBrief(e.target.value)}
          rows={5}
          style={{ ...field, resize: 'vertical', lineHeight: 1.6 }}
        />
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <Coin size={15} />
          <input value={bounty} onChange={e => setBounty(e.target.value)} style={{ ...field, width: 84 }} />
          <select value={where} onChange={e => setWhere(e.target.value)} style={{ ...field, flex: 1 }}>
            {continents.map(c => <option key={c.id} value={c.id}>{c.title}</option>)}
          </select>
        </div>
        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 4 }}>
          <Act onClick={onClose}>作罢</Act>
          <Act
            seal
            disabled={title === '' || brief === '' || where === ''}
            onClick={() => void act(async () => {
              await call('quest.post', { title, brief, bounty: Number(bounty), workspaceId: where })
              onClose()
            })}
          >
            张贴
          </Act>
        </div>
      </div>
    </div>
  )
}

/** The board: states down the left, posters in the middle, one bill open. */
function BoardPage(): ReactElement {
  const { board } = useHall()
  const [filterKey, setFilterKey] = useState<FilterKey>('all')
  const [picked, setPicked] = useState<string | undefined>(undefined)
  const [posting, setPosting] = useState(false)

  const quests = board?.quests ?? []
  const roster = board?.adventurers ?? []
  const filter = FILTERS.find(entry => entry.key === filterKey) ?? FILTERS[0] as typeof FILTERS[number]
  const shownQuests = quests.filter(filter.match)

  // Derived rather than synced: a filter change can leave the picked bill out
  // of the list, and falling back to the first one needs no effect to keep in
  // step with the board being re-read after every action.
  const open = shownQuests.find(entry => entry.id === picked) ?? shownQuests[0]

  const live = quests.filter(q => q.status !== 'done' && q.status !== 'failed').length
  const purse = roster.reduce((sum, who) => sum + who.gold, 0)
  const readings: readonly HudItem[] = [
    { icon: <Coin size={14} />, value: purse, title: '账本已发放的金币' },
    { icon: <BillIcon size={14} />, value: live, title: '在册悬赏' },
    { icon: <StampIcon size={14} />, value: quests.filter(q => q.status === 'review').length, title: '待你验收' },
    { icon: <SwordsIcon size={14} />, value: roster.length, title: '名册人数' },
  ]

  return (
    <>
      <TopBar title="悬赏栏" items={readings} />
      <div style={{ flex: 1, minHeight: 0, display: 'flex', gap: 14, padding: '4px 22px 20px' }}>
        {/* The rail of states. */}
        <div style={{
          width: 148, flex: 'none', display: 'flex', flexDirection: 'column', gap: 3,
          paddingRight: 12, borderRight: `1px solid ${C.rule}`,
        }}>
          {FILTERS.map(entry => (
            <RailRow
              key={entry.key}
              title={entry.title}
              count={quests.filter(entry.match).length}
              active={entry.key === filterKey}
              onClick={() => setFilterKey(entry.key)}
            />
          ))}
          <div style={{ flex: 1 }} />
          <div style={{ fontSize: 10, color: C.inkFaint, lineHeight: 1.7, letterSpacing: .5 }}>
            账目由账本结算，
            <br />
            等级由金币推得。
          </div>
        </div>

        {/* The wall. */}
        <div style={{
          position: 'relative', flex: 1, minWidth: 0,
          background: C.timber,
          backgroundImage: BOARD_FACE,
          ...BOARD_FRAME,
        }}>
          <Corners />
          <div style={{ position: 'absolute', inset: 6, overflowY: 'auto', padding: 12 }}>
            <div style={{
              display: 'grid', gap: '26px 16px',
              gridTemplateColumns: 'repeat(auto-fill, minmax(196px, 1fr))',
              alignItems: 'start',
            }}>
              {shownQuests.map((quest, i) => (
                <Poster
                  key={quest.id}
                  quest={quest}
                  where={board?.continents.find(c => c.id === quest.workspaceId)?.title ?? quest.workspaceId}
                  selected={open?.id === quest.id}
                  onSelect={() => setPicked(quest.id)}
                  index={i}
                />
              ))}
              {board === undefined ? null : <PostTile onClick={() => setPosting(true)} />}
            </div>
            {shownQuests.length === 0 && board !== undefined ? (
              <div style={{
                fontFamily: BRUSH, fontSize: 13, color: C.inkFaint,
                fontStyle: 'italic', padding: '20px 4px 0', letterSpacing: 1,
              }}>
                这一栏空空，静候豪杰。
              </div>
            ) : null}
          </div>
          {posting && board !== undefined
            ? <PostBill continents={board.continents} onClose={() => setPosting(false)} />
            : null}
        </div>

        {/* The bill in hand. */}
        <div style={{ width: 330, flex: 'none' }}>
          {board === undefined ? null : <Detail quest={open} board={board} />}
        </div>
      </div>
    </>
  )
}

/** One adventurer's plate in the register. Gold-rank and legend medallions
 * carry a breathing aura — the register should show off its champions. */
function MemberCard({ who, index }: { who: Adventurer; index: number }): ReactElement {
  const rank = rankOf(who.gold)
  const shining = who.gold >= 2000
  return (
    <div style={{
      position: 'relative',
      background: `linear-gradient(180deg, ${C.panel}, ${C.panelDeep})`,
      padding: 17, display: 'flex', flexDirection: 'column', gap: 9,
      animation: `rpg-rise .34s ease-out ${Math.min(index, 8) * 50}ms backwards`,
      ...frame({ weight: 'heavy' }),
    }}>
      <Corners size={16} />
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <span aria-hidden style={{
          display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
          width: 28, height: 28, borderRadius: '50%', flex: 'none',
          background: rank.metal,
          animation: shining ? 'rpg-glow 2.8s ease-in-out infinite' : undefined,
          boxShadow: 'inset 0 1px 1px rgba(255,255,255,.4), inset 0 -1px 2px rgba(0,0,0,.3), 0 2px 4px rgba(0,0,0,.45)',
          color: 'rgba(30,22,10,.85)', fontSize: 13, lineHeight: 1,
        }}>
          {rank.mark}
        </span>
        <span style={{
          flex: 1, minWidth: 0, fontFamily: BRUSH, fontSize: 18, fontWeight: 700,
          letterSpacing: 1, color: C.ink,
        }}>
          {who.name}
        </span>
        <Gold amount={who.gold} tone={C.gold} />
      </div>
      <div style={{ fontSize: 11, color: C.inkFaint, letterSpacing: .5 }}>
        {rank.name} · <span style={{ fontFamily: FANTASY }}>{who.model.model}</span>
      </div>
      {who.description === undefined ? null
        : <div style={{ fontSize: 12, color: C.inkSoft, lineHeight: 1.65 }}>{who.description}</div>}

      <Fleuron>·</Fleuron>

      <div style={{ display: 'flex', gap: 14, fontSize: 11, color: C.inkFaint }}>
        <span><span style={{ color: C.moss }}>⚑</span> {who.completed} 胜</span>
        <span><span style={{ color: C.wax }}>✕</span> {who.failed} 负</span>
        {who.inProgress > 0 ? <span style={{ color: C.moss }}>远征中 {who.inProgress}</span> : null}
      </div>
      <RankBar gold={who.gold} />

      {/* Anything wrong with him is said out loud, with its reason (§7). */}
      {who.unusable === undefined ? null
        : <div style={{ fontSize: 11, color: C.wax, lineHeight: 1.6 }}>⚠ {who.unusable}</div>}
      {who.pendingRestart === undefined ? null
        : <div style={{ fontSize: 11, color: C.gold, lineHeight: 1.6 }}>⟳ {who.pendingRestart}</div>}
      {who.handEdited
        ? <div style={{ fontSize: 11, color: C.inkFaint }}>✎ 组装由你手工管理</div>
        : null}

      <div style={{ display: 'flex', gap: 8, marginTop: 'auto', paddingTop: 4 }}>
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
  const quests = board?.quests ?? []
  const purse = roster.reduce((sum, who) => sum + who.gold, 0)
  const readings: readonly HudItem[] = [
    { icon: <Coin size={14} />, value: purse, title: '账本已发放的金币' },
    { icon: <SwordsIcon size={14} />, value: roster.length, title: '名册人数' },
    { icon: <BillIcon size={14} />, value: roster.reduce((n, who) => n + who.completed, 0), title: '累计完成' },
    { icon: <StampIcon size={14} />, value: quests.filter(q => q.status === 'active').length, title: '远征中' },
  ]

  return (
    <>
      <TopBar title="冒险者名册" items={readings} />
      <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: '4px 22px 24px' }}>
        {/* The recruit plate is anchored to a rule rather than floated: alone in
            the corner it read as a stray control belonging to the top bar. */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 16 }}>
          <div style={{ flex: 1, minWidth: 0 }}><SectionHead>在册冒险家</SectionHead></div>
          <div style={{ width: 176, flex: 'none' }}>
            <Cta onClick={() => void openForm({ kind: 'recruit' })}>招 募</Cta>
          </div>
        </div>
        {roster.length === 0 ? (
          <div style={{
            position: 'relative', maxWidth: 460, margin: '40px auto 0',
            padding: '46px 24px', textAlign: 'center',
            background: `linear-gradient(180deg, ${C.panel}, ${C.panelDeep})`,
            ...frame({ weight: 'heavy' }),
          }}>
            <Corners />
            <div style={{ fontFamily: TITLE, fontSize: 20, letterSpacing: 3, marginBottom: 10, color: C.gold }}>
              名册上还没有人
            </div>
            <div style={{ fontSize: 12.5, color: C.inkFaint, marginBottom: 20, lineHeight: 1.8 }}>
              招募一位冒险家，给他人设、技能与模型，他就能接下悬赏。
            </div>
            <div style={{ maxWidth: 200, margin: '0 auto' }}>
              <Cta onClick={() => void openForm({ kind: 'recruit' })}>招募第一位</Cta>
            </div>
          </div>
        ) : (
          <div style={{
            display: 'grid', gap: 16,
            gridTemplateColumns: 'repeat(auto-fill, minmax(290px, 1fr))',
          }}>
            {roster.map((who, i) => <MemberCard key={who.id} who={who} index={i} />)}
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
      // The hall itself, behind everything: a painting under a heavy scrim, so
      // the page has depth without any of its text being read off a photograph.
      background: C.ground,
      backgroundImage: `${VIGNETTE}, ${C.hallScrim}, url("${ASSETS}/art/hall.jpg"), ${FINE_GRAIN}`,
      backgroundSize: 'auto, auto, cover, auto',
      backgroundPosition: 'center, center, center 30%, center',
      backgroundRepeat: 'no-repeat, no-repeat, no-repeat, repeat',
      color: C.ink,
      display: 'flex', flexDirection: 'column',
      fontSize: 13, fontFamily: BRUSH,
    }}>
      <RpgFx />
      {/* The hall's air: a lantern halo breathing over the page, dust motes
          climbing through it. Both pointer-transparent and cheap. */}
      <div aria-hidden style={{
        position: 'absolute', inset: 0, pointerEvents: 'none',
        background: 'radial-gradient(60% 44% at 50% -8%, rgba(217,178,58,.14), transparent 72%)',
        animation: 'rpg-lantern 4.2s ease-in-out infinite',
      }} />
      <Motes />
      {error === undefined ? null : (
        <div style={{
          display: 'flex', alignItems: 'center', gap: 9,
          padding: '10px 22px', fontSize: 12, lineHeight: 1.6,
          color: 'var(--dsw-alias-state-error-primary)',
          borderBottom: `1px solid ${C.rule}`,
          background: 'var(--dsw-alias-interactive-bg-hover-danger)',
        }}>
          <Seal size={16} glyph="!" />
          <span>{error}</span>
        </div>
      )}
      {busy ? (
        <div style={{
          position: 'absolute', top: 0, left: 0, right: 0, height: 2, zIndex: 5,
          background: `linear-gradient(90deg, transparent, ${C.gold}, transparent)`,
          backgroundSize: '360px 100%', backgroundRepeat: 'no-repeat',
          animation: 'rpg-shimmer 1.3s linear infinite',
          opacity: .9,
        }} />
      ) : null}

      {view === 'board' ? <BoardPage /> : <RosterPage />}
    </div>
  )
}
