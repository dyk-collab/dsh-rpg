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
 * The board page has three depths, the way a hall actually hangs its bills.
 * The OVERVIEW is five boards side by side — one per state of a quest's life —
 * each with its bills pinned small; the whole guild's workload is readable
 * from across the room. Stepping into a board opens the LANE: that state's
 * posters at full size, a wall and nothing else. And clicking any bill —
 * mini or full — takes THAT BILL down: it fills the main area as its own
 * page, the sheet on one side and a stone panel on the other. A poster is a
 * doorway, never a selection; there is no side panel tracking "the current
 * bill", because reviewing a delivery needs a feedback field and three
 * distinct verdicts, and those deserve a whole page, not a 330px gutter.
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
  agedPaper, BackIcon, BillIcon, BOARD_FACE, BOARD_FRAME, C, Coin, Corners, Cta, FIELD_WELL,
  FINE_GRAIN, Fleuron, frame, Gold, GradeMeter, hashOf, Hud, IconTile, InkStamp,
  Lozenge, MagicSeal, Motes, PAPER_CARD, Pin, QuillIcon, RankBar, RefreshIcon,
  RewardTile, RpgFx, ASSETS, Scene, Seal, SectionHead, SpeechIcon,
  StampIcon, SwordsIcon, tilt, TitlePlaque, VIGNETTE, WaxRibbon, deckle,
  type HudItem,
} from './rpg.tsx'

/** Which board of the hall the page has stepped into; undefined is the overview. */
type LaneKey = 'open' | 'assigned' | 'active' | 'review' | 'settled'

/**
 * The five hanging boards. `settled` folds `done` and `failed` together: both
 * are over, and a board each would be two mostly-empty columns — the minis'
 * chops keep the two endings distinguishable.
 *
 * `empty` is what a bare board says, each in its own words: one generic shrug
 * repeated five times across the wall would read as a rendering fault, not as
 * five rooms that happen to be quiet.
 */
const LANES: readonly {
  key: LaneKey
  title: string
  /** The lane's identifying colour — worn by its lintel lozenge and count. */
  tone: string
  empty: string
  match: (quest: Quest) => boolean
}[] = [
  { key: 'open', title: '待领', tone: C.gold, empty: '板上无单，写一张贴上来。', match: q => q.status === 'open' },
  { key: 'assigned', title: '已委派', tone: C.steel, empty: '还没有人领命整装。', match: q => q.status === 'assigned' },
  { key: 'active', title: '远征中', tone: C.moss, empty: '此刻无人在外。', match: q => q.status === 'active' },
  { key: 'review', title: '待验收', tone: C.wax, empty: '还没有交付等你过目。', match: q => q.status === 'review' },
  { key: 'settled', title: '已结案', tone: C.inkFaint, empty: '案卷还未写下第一笔。', match: q => q.status === 'done' || q.status === 'failed' },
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

/**
 * One lane's tab in the passage bar a lane view wears: the rail's carved-plate
 * grammar turned horizontal, so hopping between lanes never requires walking
 * back out to the overview. The idle tab's lozenge keeps the lane's tone —
 * the five colours are the same ones the overview's lintels taught.
 */
function LaneTab(
  { title, tone, count, active, onClick }: {
    title: string; tone: string; count: number; active: boolean; onClick: () => void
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
        display: 'inline-flex', alignItems: 'center', gap: 7,
        padding: '7px 13px',
        fontFamily: BRUSH, fontSize: 12.5, letterSpacing: 2,
        color: active ? C.gold : hover ? C.ink : C.inkSoft,
        background: active
          ? 'linear-gradient(180deg, rgba(217,178,58,.18), rgba(217,178,58,.05))'
          : hover ? C.hover : 'transparent',
        border: `1px solid ${active ? C.goldDim : C.rule}`,
        borderRadius: 2,
        boxShadow: active ? 'inset 0 0 10px rgba(233,205,125,.15), 0 1px 4px rgba(0,0,0,.3)' : 'none',
        cursor: 'pointer',
        transition: 'background .12s, color .12s',
      }}
    >
      <Lozenge size={6} filled={active} tone={active ? C.gold : tone} />
      <span>{title}</span>
      <span style={{
        fontFamily: FANTASY, fontSize: 11.5, fontVariantNumeric: 'tabular-nums',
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
 * the nail a little. Clicking it is not a selection but a departure: the bill
 * becomes its own page. The rise-in stagger lives on an outer wrapper so its
 * transform animation cannot fight the tilt.
 */
function Poster(
  { quest, where, onOpen, index }: {
    quest: Quest; where: string; onOpen: () => void; index: number
  },
): ReactElement {
  const [held, setHeld] = useState(false)
  const settled = quest.status === 'done' || quest.status === 'failed'
  const state = STATE[quest.status] ?? { label: quest.status, tone: C.inkFaint }

  // A masked sheet cannot carry a box-shadow — the mask clips it — so depth
  // and hover lift become stacked drop-shadows on this wrapper, which follow
  // the torn silhouette instead of a rectangle.
  const lift = held
    ? 'drop-shadow(0 6px 12px rgba(0,0,0,.5)) drop-shadow(0 14px 24px rgba(0,0,0,.3))'
    : 'drop-shadow(0 1px 2px rgba(0,0,0,.4)) drop-shadow(0 7px 14px rgba(0,0,0,.28))'

  return (
    // The hang offset staggers each column off the ruler line: real bills are
    // pinned by hand, and three perfectly level rows read as a spreadsheet.
    // Hash-derived (never random) so the wall holds still across re-renders.
    <div style={{
      animation: `rpg-rise .34s ease-out ${Math.min(index, 11) * 45}ms backwards`,
      paddingTop: (hashOf(quest.id) >> 2) % 3 * 6,
    }}>
      <button
        type="button"
        onClick={onOpen}
        onMouseEnter={() => setHeld(true)}
        onMouseLeave={() => setHeld(false)}
        style={{
          position: 'relative',
          display: 'block', width: '100%', padding: 0, border: 'none',
          background: 'none', textAlign: 'left', cursor: 'pointer',
          filter: settled ? `saturate(.72) ${lift}` : lift,
          transform: settled ? 'none' : held ? 'rotate(0deg) translateY(-3px)' : tilt(quest.id),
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

/**
 * The blank sheet at the end of the wall: the way to post a new bounty.
 * `compact` is its overview size — on the 待领 board it stands at the foot of
 * the mini column, so posting is reachable without stepping into the lane.
 */
function PostTile({ onClick, compact = false }: { onClick: () => void; compact?: boolean }): ReactElement {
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
        gap: compact ? 6 : 10, minHeight: compact ? 88 : 200, width: '100%',
        padding: compact ? 10 : 16,
        background: hover ? 'rgba(217,178,58,.07)' : 'transparent',
        border: `1px dashed ${hover ? C.gold : C.ruleStrong}`,
        borderRadius: 2,
        // inkSoft, not inkFaint: the tile sits directly on timber, and the
        // light palette's faint ink all but vanishes against the pale board.
        color: hover ? C.gold : C.inkSoft,
        cursor: 'pointer',
        transition: 'background .14s, border-color .14s, color .14s',
      }}
    >
      {compact ? null : <Corners size={16} />}
      <QuillIcon size={compact ? 18 : 26} />
      <span style={{ fontFamily: BRUSH, fontSize: compact ? 12 : 13.5, letterSpacing: 2.5 }}>张贴新悬赏</span>
    </button>
  )
}

/**
 * A poster at overview scale: the same aged, torn, pinned sheet as `Poster`,
 * kept small enough that five boards of them share one wall. The lane's lintel
 * already names the state, so the mini carries none of the poster's state
 * dressing — the one exception is the settled board, which folds two endings
 * together and needs the chop's colour to tell a paid bill from a torn one.
 * Settled minis also drop their painting: the archive files its bills, it does
 * not advertise them.
 */
function MiniPoster(
  { quest, aside, index, onPick }: {
    quest: Quest
    /** The sheet's one line of context — who carries it, or where it points. */
    aside: string
    index: number
    onPick: () => void
  },
): ReactElement {
  const [held, setHeld] = useState(false)
  const settled = quest.status === 'done' || quest.status === 'failed'
  const lift = held
    ? 'drop-shadow(0 5px 10px rgba(0,0,0,.5)) drop-shadow(0 10px 18px rgba(0,0,0,.3))'
    : 'drop-shadow(0 1px 2px rgba(0,0,0,.4)) drop-shadow(0 5px 10px rgba(0,0,0,.26))'
  return (
    <div style={{ animation: `rpg-rise .3s ease-out ${Math.min(index, 9) * 40}ms backwards` }}>
      <button
        type="button"
        // The whole board underneath is itself a doorway into the lane; the
        // stop keeps one click from being both "this bill" and "this board".
        onClick={e => { e.stopPropagation(); onPick() }}
        onMouseEnter={() => setHeld(true)}
        onMouseLeave={() => setHeld(false)}
        style={{
          position: 'relative',
          display: 'block', width: '100%', padding: 0, border: 'none',
          background: 'none', textAlign: 'left', cursor: 'pointer',
          filter: settled ? `saturate(.72) ${lift}` : lift,
          transform: settled ? 'none' : held ? 'rotate(0deg) translateY(-2px)' : tilt(quest.id),
          transition: 'transform .16s ease, filter .16s ease',
        }}
      >
        <div style={{
          ...PAPER_CARD,
          backgroundImage: agedPaper(quest.id),
          position: 'relative',
          padding: '10px 11px 11px',
          opacity: settled ? .74 : 1,
          WebkitMaskImage: deckle(quest.id),
          maskImage: deckle(quest.id),
          WebkitMaskSize: '100% 100%',
          maskSize: '100% 100%',
        }}>
          <div style={{
            fontFamily: HAND, fontSize: 14.5, lineHeight: 1.35, color: C.paperInk,
            // Clear of the verdict chop, which overlays the sheet's corner.
            paddingRight: settled ? 28 : 0,
            display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden',
          }}>
            {quest.title}
          </div>
          {settled ? null : <div style={{ marginTop: 8 }}><Scene id={quest.id} height={44} /></div>}
          <div style={{
            display: 'flex', alignItems: 'center', gap: 6,
            marginTop: 8, paddingTop: 7, borderTop: '1px solid rgba(96,66,22,.28)',
          }}>
            <Gold amount={quest.bounty} size={12} />
            <span style={{
              flex: 1, minWidth: 0, textAlign: 'right',
              fontSize: 10.5, color: C.paperSoft,
              overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis',
            }}>
              {aside}
            </span>
          </div>
          {settled ? (
            <span style={{ position: 'absolute', top: 7, right: 8 }}>
              <InkStamp
                char={quest.status === 'done' ? '验' : '废'}
                size={24}
                tone={quest.status === 'done' ? undefined : 'rgb(101,96,84)'}
              />
            </span>
          ) : null}
        </div>
        {settled ? null : <Pin />}
      </button>
    </div>
  )
}

/**
 * One hanging board of the overview. The whole panel is a doorway — clicking
 * anywhere on it steps into the lane, and clicking one bill steps in with that
 * bill already in hand (the minis stop propagation so both gestures coexist).
 * The lintel is a real button so the doorway exists for the keyboard too.
 *
 * `quests` is undefined while the board is still being read; the lane then
 * hangs ghost sheets, torn like everything else on this wall.
 */
function LaneBoard(
  { lane, quests, asideOf, index, onOpen, onPick, onPost }: {
    lane: typeof LANES[number]
    quests: readonly Quest[] | undefined
    asideOf: (quest: Quest) => string
    index: number
    onOpen: () => void
    onPick: (id: string) => void
    onPost?: (() => void) | undefined
  },
): ReactElement {
  const [hover, setHover] = useState(false)
  return (
    <div
      onClick={onOpen}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      style={{
        position: 'relative', flex: '1 0 176px', minWidth: 0,
        display: 'flex', flexDirection: 'column',
        background: C.timber,
        backgroundImage: BOARD_FACE,
        ...frame({ weight: 'heavy', lit: hover }),
        cursor: 'pointer',
        animation: `rpg-rise .34s ease-out ${index * 55}ms backwards`,
        transition: 'box-shadow .16s',
      }}
    >
      <Corners size={14} />

      {/* The carved lintel: the lane's name, its tone, its count. */}
      <button
        type="button"
        onClick={e => { e.stopPropagation(); onOpen() }}
        style={{
          flex: 'none', display: 'flex', alignItems: 'center', gap: 8,
          margin: 0, padding: '11px 13px 9px', width: '100%',
          background: `linear-gradient(180deg, ${C.raised}, rgba(0,0,0,.12))`,
          border: 'none', borderBottom: `1px solid ${C.rule}`,
          textAlign: 'left', cursor: 'pointer',
        }}
      >
        <Lozenge size={8} tone={lane.tone} />
        <span style={{
          fontFamily: BRUSH, fontSize: 14.5, letterSpacing: 3,
          color: hover ? C.gold : C.ink, transition: 'color .12s',
        }}>
          {lane.title}
        </span>
        <span style={{ flex: 1 }} />
        <span style={{
          fontFamily: FANTASY, fontSize: 13, fontVariantNumeric: 'tabular-nums',
          color: lane.tone,
        }}>
          {quests?.length ?? '…'}
        </span>
        <span aria-hidden style={{
          color: C.gold, fontSize: 11, lineHeight: 1,
          opacity: hover ? 1 : 0, transform: hover ? 'none' : 'translateX(-4px)',
          transition: 'opacity .14s, transform .14s',
        }}>
          ▸
        </span>
      </button>
      {/* The lane's colour painted once more, as a hairline the lintel casts. */}
      <span aria-hidden style={{
        flex: 'none', height: 2,
        background: `linear-gradient(90deg, transparent, ${lane.tone}, transparent)`,
        opacity: .5,
      }} />

      <div style={{
        flex: 1, minHeight: 0, overflowY: 'auto',
        display: 'flex', flexDirection: 'column', gap: 18,
        padding: '16px 12px 20px',
      }}>
        {quests === undefined
          ? Array.from({ length: 2 }, (_, i) => (
              <div key={i} style={{
                height: 108, flex: 'none', borderRadius: 2,
                background: 'var(--dsw-alias-bg-skeleton)',
                WebkitMaskImage: deckle(`ghost-${lane.key}-${i}`),
                maskImage: deckle(`ghost-${lane.key}-${i}`),
                WebkitMaskSize: '100% 100%',
                maskSize: '100% 100%',
                animation: `rpg-lantern 1.7s ease-in-out ${(index * 2 + i) * 140}ms infinite`,
              }} />
            ))
          : quests.map((quest, i) => (
              <MiniPoster
                key={quest.id}
                quest={quest}
                aside={asideOf(quest)}
                index={i}
                onPick={() => onPick(quest.id)}
              />
            ))}
        {quests !== undefined && quests.length === 0 ? (
          <div style={{
            fontFamily: BRUSH, fontSize: 12, fontStyle: 'italic',
            // On timber, like the post tile — soft ink or it drowns in light.
            color: C.inkSoft, letterSpacing: 1, lineHeight: 1.8,
            padding: '8px 2px',
          }}>
            {lane.empty}
          </div>
        ) : null}
        {quests !== undefined && onPost !== undefined ? (
          <div onClick={e => e.stopPropagation()}>
            <PostTile compact onClick={onPost} />
          </div>
        ) : null}
      </div>
    </div>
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

/** One clickable step of the passage crumb a bill's page wears. */
function Crumb({ children, onClick }: { children: string; onClick: () => void }): ReactElement {
  const [hover, setHover] = useState(false)
  return (
    <button
      type="button"
      onClick={onClick}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      style={{
        padding: 0, border: 'none', background: 'none',
        fontFamily: BRUSH, fontSize: 12.5, letterSpacing: 2,
        color: hover ? C.gold : C.inkSoft,
        cursor: 'pointer', transition: 'color .12s',
      }}
    >
      {children}
    </button>
  )
}

/**
 * A quest's own page — where clicking any poster lands, mini or full. The
 * sheet is finally read at arm's length instead of across the room: the writ
 * carries everything the adventurer's world knows (title, painting, brief),
 * and the stone panel beside it carries everything only the guild knows
 * (dossier, bounty, verdicts). Paper reads; stone acts.
 */
function QuestPage(
  { quest, board, onBack, onOverview, onLane }: {
    quest: Quest
    board: Board
    /** Put the bill back where it was taken from. */
    onBack: () => void
    onOverview: () => void
    onLane: (lane: LaneKey) => void
  },
): ReactElement {
  const [feedback, setFeedback] = useState('')
  const [pick, setPick] = useState('')

  const who = board.adventurers.find(entry => entry.id === quest.adventurerId)
  const where = board.continents.find(entry => entry.id === quest.workspaceId)
  const state = STATE[quest.status] ?? { label: quest.status, tone: C.inkFaint }
  const settled = quest.status === 'done' || quest.status === 'failed'
  const lane = LANES.find(entry => entry.match(quest))

  return (
    <div style={{
      flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column',
      gap: 12, padding: '4px 22px 20px',
    }}>
      {/* The passage crumb: the way back, then where this bill hangs. The
          title is shown but not a link — you are already holding it. */}
      <div style={{ flex: 'none', display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
        <IconTile icon={<BackIcon />} title="放回墙上" onClick={onBack} />
        <span aria-hidden style={{ width: 1, height: 22, background: C.rule, margin: '0 2px' }} />
        <Crumb onClick={onOverview}>悬赏栏</Crumb>
        {lane === undefined ? null : (
          <>
            <span aria-hidden style={{ color: C.inkFaint, fontSize: 11 }}>·</span>
            <Crumb onClick={() => onLane(lane.key)}>{lane.title}</Crumb>
          </>
        )}
        <span aria-hidden style={{ color: C.inkFaint, fontSize: 11 }}>·</span>
        <span style={{
          fontFamily: BRUSH, fontSize: 12.5, letterSpacing: 2, color: C.gold,
          minWidth: 0, overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis',
        }}>
          {quest.title}
        </span>
      </div>

      <div style={{ flex: 1, minHeight: 0, display: 'flex', gap: 18, animation: 'rpg-rise .3s ease-out backwards' }}>
        {/* The writ at reading size. Its column scrolls; the sheet keeps a
            book-page measure so a short brief still looks like a document,
            not a lost postcard on a huge wall. */}
        <div style={{ flex: 1, minWidth: 0, overflowY: 'auto' }}>
          <div style={{
            position: 'relative', maxWidth: 680, margin: '8px auto 30px',
            filter: 'drop-shadow(0 2px 5px rgba(0,0,0,.5)) drop-shadow(0 18px 38px rgba(0,0,0,.42))',
          }}>
            <div style={{
              background: C.paper,
              backgroundImage: agedPaper(quest.id),
              color: C.paperInk,
              borderRadius: 2,
              padding: '30px 34px 36px',
              transform: 'rotate(-.3deg)',
              opacity: settled ? .82 : 1,
              WebkitMaskImage: deckle(quest.id),
              maskImage: deckle(quest.id),
              WebkitMaskSize: '100% 100%',
              maskSize: '100% 100%',
            }}>
              <div style={{
                fontFamily: HAND, fontSize: 27, lineHeight: 1.4, letterSpacing: 1,
                textAlign: 'center', marginBottom: 6,
              }}>
                {quest.title}
              </div>
              {/* A sepia rule, not the gilt scrollwork: gold thread belongs to
                  stone; on parchment the divider is drawn in ink. */}
              <div aria-hidden style={{
                height: 1, margin: '10px 10% 18px',
                background: 'linear-gradient(90deg, transparent, rgba(96,66,22,.45), transparent)',
              }} />

              <div style={{ position: 'relative' }}>
                <Scene id={quest.id} height={210} />
                {/* Straddling the painting's bottom edge, like the poster's
                    chop: multiply ink drowns mid-painting, and lands only
                    where at least half of it can reach paper. */}
                {settled ? (
                  <span style={{
                    position: 'absolute', top: '96%', left: '62%',
                    transform: 'translate(-50%, -50%)', zIndex: 2,
                  }}>
                    <MagicSeal
                      char={quest.status === 'done' ? '验' : '废'}
                      size={150}
                      tilt={-11}
                      tone={quest.status === 'done' ? '#c4443a' : '#8b8578'}
                    />
                  </span>
                ) : null}
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 10, margin: '16px 0 0' }}>
                <GradeMeter bounty={quest.bounty} label={false} />
                <span style={{ flex: 1 }} />
                <span style={{ fontSize: 12, letterSpacing: 1.5, color: C.paperSoft }}>{state.label}</span>
                <Gold amount={quest.bounty} size={15} />
              </div>

              <div aria-hidden style={{
                height: 1, margin: '16px 0 18px',
                background: 'linear-gradient(90deg, rgba(96,66,22,.40), transparent)',
              }} />

              {/* The one field that reaches the model — shown in full, never
                  elided, written straight on the sheet. */}
              <div style={{
                fontSize: 13.5, lineHeight: 2,
                whiteSpace: 'pre-wrap', wordBreak: 'break-word',
              }}>
                {quest.brief}
              </div>
            </div>
            {/* Both overhang the torn rim, so they live outside the mask —
                and a settled bill wears neither: it is filed, not hung. */}
            {settled ? null : <Pin />}
            {settled ? null : <WaxRibbon glyph={quest.status === 'review' ? '验' : '✶'} />}
          </div>
        </div>

        {/* The guild's side of the desk. */}
        <div style={{
          width: 330, flex: 'none', position: 'relative',
          display: 'flex', flexDirection: 'column',
          background: `linear-gradient(180deg, ${C.panel}, ${C.panelDeep})`,
          ...frame({ weight: 'heavy' }),
        }}>
          <Corners />
          <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: '18px 18px 4px' }}>
            <div style={{ margin: '0 0 8px' }}><SectionHead>卷宗</SectionHead></div>
            <div style={{ display: 'grid', gap: 6 }}>
              <Row label="状态"><span style={{ color: state.tone }}>{state.label}</span></Row>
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
              // The material, not a black wash: a fixed rgba() darkens the
              // stone palette into grey mud while looking right on night.
              background: C.panelDeep,
            }}>
              {quest.status === 'open' ? (
                <>
                  <select className="rpg-stone-well" value={pick} onChange={e => setPick(e.target.value)} style={field}>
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
                    className="rpg-stone-well"
                    value={feedback}
                    placeholder="评审意见…"
                    rows={4}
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
                    {/* Ordinary user feedback — no bounty, no "sent back",
                        nothing that tells him he is inside a game. */}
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
                  {/* The only act that moves gold, and it is a click by the
                      user — nothing in the system may pay a bounty on its
                      own (§3). */}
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
      </div>
    </div>
  )
}

/**
 * A field written ON the writ: a pale ink-well wash rather than the app's
 * dark stone wells — a stone-toned input punched into parchment reads as a
 * hole in the sheet, which is exactly what the first draft looked like.
 */
const inkWell: CSSProperties = {
  width: '100%', boxSizing: 'border-box',
  padding: '7px 10px', fontSize: 12.5, fontFamily: 'inherit',
  color: C.paperInk,
  background: 'rgba(255,252,240,.42)',
  border: '1px solid rgba(96,66,22,.45)',
  borderRadius: 2,
  boxShadow: 'inset 0 1px 3px rgba(60,42,16,.22)',
}

/**
 * The posting desk, unfolded as a writ over the board — the same torn, pinned
 * sheet as the posters it mints, because it IS one of them being written.
 * Depth lives on a wrapper (`drop-shadow` follows the torn rim; the mask
 * would clip a `box-shadow`), and the pin overhangs OUTSIDE the masked sheet.
 */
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
          position: 'relative', width: 440, maxWidth: '90%',
          transform: 'rotate(-.5deg)',
          filter: 'drop-shadow(0 2px 5px rgba(0,0,0,.5)) drop-shadow(0 16px 34px rgba(0,0,0,.45))',
        }}
      >
        <div style={{
          background: C.paper, backgroundImage: agedPaper('post-a-bill'),
          color: C.paperInk,
          borderRadius: 2, padding: '24px 24px 20px', display: 'grid', gap: 10,
          WebkitMaskImage: deckle('post-a-bill'),
          maskImage: deckle('post-a-bill'),
          WebkitMaskSize: '100% 100%',
          maskSize: '100% 100%',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Seal size={22} glyph="✎" />
            <span style={{ fontFamily: HAND, fontSize: 24, letterSpacing: 2 }}>张贴新悬赏</span>
          </div>
          <div style={{
            fontSize: 10.5, color: C.paperSoft, letterSpacing: .5, lineHeight: 1.6,
            margin: '-4px 0 2px', paddingBottom: 8,
            borderBottom: '1px solid rgba(96,66,22,.30)',
          }}>
            标题与赏金留在板上；只有委托详情会送到接单人的眼前。
          </div>
          <input
            className="rpg-ink-well"
            value={title}
            placeholder="悬赏标题"
            onChange={e => setTitle(e.target.value)}
            style={{ ...inkWell, fontFamily: HAND, fontSize: 17, letterSpacing: 1 }}
          />
          <textarea
            className="rpg-ink-well"
            value={brief}
            placeholder="委托详情 —— 唯一会送到冒险家眼前的文字"
            onChange={e => setBrief(e.target.value)}
            rows={5}
            style={{ ...inkWell, resize: 'vertical', lineHeight: 1.7 }}
          />
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <Coin size={16} />
            <input
              className="rpg-ink-well"
              value={bounty}
              onChange={e => setBounty(e.target.value)}
              style={{ ...inkWell, width: 84, fontFamily: FANTASY, fontVariantNumeric: 'tabular-nums' }}
            />
            <select value={where} onChange={e => setWhere(e.target.value)} style={{ ...inkWell, flex: 1 }}>
              {continents.map(c => <option key={c.id} value={c.id}>{c.title}</option>)}
            </select>
          </div>
          <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', alignItems: 'center', marginTop: 2 }}>
            <button
              type="button"
              onClick={onClose}
              style={{
                padding: '6px 14px', fontSize: 12.5, fontFamily: BRUSH, letterSpacing: 2,
                color: C.paperSoft, background: 'transparent',
                border: '1px solid rgba(96,66,22,.40)', borderRadius: 2, cursor: 'pointer',
              }}
            >
              作罢
            </button>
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
        {/* Overhangs the torn rim, so it lives outside the masked sheet. */}
        <Pin />
      </div>
    </div>
  )
}

/**
 * The board page: the hall's five boards at a glance, one board stepped into,
 * or one bill in hand. Which depth it is at is plain component state — the
 * overview is the page's own front door, not a route anybody links to.
 *
 * `questId` rides ON TOP of `laneKey` rather than replacing it: the lane you
 * came through stays put underneath, so putting the bill back returns you to
 * the wall you took it from — or to the overview, if you took it from there.
 * The quest itself is looked up fresh each render; if an action or a refresh
 * removed it, the page simply falls through to whatever is underneath.
 */
function BoardPage(): ReactElement {
  const { board } = useHall()
  const [laneKey, setLaneKey] = useState<LaneKey | undefined>(undefined)
  const [questId, setQuestId] = useState<string | undefined>(undefined)
  const [posting, setPosting] = useState(false)

  const quests = board?.quests ?? []
  const roster = board?.adventurers ?? []
  const lane = LANES.find(entry => entry.key === laneKey)
  const shownQuests = lane === undefined ? [] : quests.filter(lane.match)
  const held = questId === undefined ? undefined : quests.find(entry => entry.id === questId)

  const live = quests.filter(q => q.status !== 'done' && q.status !== 'failed').length
  const purse = roster.reduce((sum, who) => sum + who.gold, 0)
  const readings: readonly HudItem[] = [
    { icon: <Coin size={14} />, value: purse, title: '账本已发放的金币' },
    { icon: <BillIcon size={14} />, value: live, title: '在册悬赏' },
    { icon: <StampIcon size={14} />, value: quests.filter(q => q.status === 'review').length, title: '待你验收' },
    { icon: <SwordsIcon size={14} />, value: roster.length, title: '名册人数' },
  ]

  /** The one line of context a mini shows: its bearer once it has one, its
   * continent before that. */
  const asideOf = (quest: Quest): string => {
    const who = roster.find(entry => entry.id === quest.adventurerId)
    if (who !== undefined) return who.name
    return board?.continents.find(c => c.id === quest.workspaceId)?.title ?? quest.workspaceId
  }

  // One bill in hand: it fills the page, wherever it was taken from.
  if (held !== undefined && board !== undefined) {
    return (
      <>
        <TopBar title="悬赏栏" items={readings} />
        <QuestPage
          quest={held}
          board={board}
          onBack={() => setQuestId(undefined)}
          onOverview={() => { setQuestId(undefined); setLaneKey(undefined) }}
          onLane={key => { setQuestId(undefined); setLaneKey(key) }}
        />
      </>
    )
  }

  if (lane === undefined) {
    return (
      <>
        <TopBar title="悬赏栏" items={readings} />
        {/* The hall's five boards. The row scrolls sideways rather than letting
            lanes collapse below the width one mini poster needs to stay paper. */}
        <div style={{
          flex: 1, minHeight: 0, display: 'flex', gap: 13,
          padding: '4px 22px 20px', overflowX: 'auto',
        }}>
          {LANES.map((entry, i) => (
            <LaneBoard
              key={entry.key}
              lane={entry}
              quests={board === undefined ? undefined : quests.filter(entry.match)}
              asideOf={asideOf}
              index={i}
              onOpen={() => setLaneKey(entry.key)}
              onPick={id => setQuestId(id)}
              onPost={entry.key === 'open' ? () => setPosting(true) : undefined}
            />
          ))}
        </div>
        {/* Anchored to the page (the nearest positioned ancestor), so the writ
            covers the whole hall rather than one scrolling column. */}
        {posting && board !== undefined
          ? <PostBill continents={board.continents} onClose={() => setPosting(false)} />
          : null}
      </>
    )
  }

  return (
    <>
      <TopBar title="悬赏栏" items={readings} />
      <div style={{
        flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column',
        gap: 12, padding: '4px 22px 20px',
      }}>
        {/* The passage bar: the way back out, then every lane as a tab so the
            next board is one step sideways instead of two steps through the
            overview. */}
        <div style={{ flex: 'none', display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <IconTile icon={<BackIcon />} title="回到总览" onClick={() => setLaneKey(undefined)} />
          <span aria-hidden style={{ width: 1, height: 22, background: C.rule, margin: '0 4px' }} />
          {LANES.map(entry => (
            <LaneTab
              key={entry.key}
              title={entry.title}
              tone={entry.tone}
              count={quests.filter(entry.match).length}
              active={entry.key === lane.key}
              onClick={() => setLaneKey(entry.key)}
            />
          ))}
        </div>

        {/* The wall, all one state, wall to wall — a poster is a doorway to
            its own page, so nothing here needs a gutter for details. */}
        <div style={{
          position: 'relative', flex: 1, minHeight: 0,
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
              {/* While the board is being read, the wall shows ghost bills —
                  torn-sheet silhouettes, so even the loading state is made of
                  paper rather than of gray rounded rectangles. */}
              {board === undefined
                ? Array.from({ length: 6 }, (_, i) => (
                    <div key={i} style={{
                      height: 224, borderRadius: 2,
                      background: 'var(--dsw-alias-bg-skeleton)',
                      WebkitMaskImage: deckle(`ghost-${i}`),
                      maskImage: deckle(`ghost-${i}`),
                      WebkitMaskSize: '100% 100%',
                      maskSize: '100% 100%',
                      animation: `rpg-lantern 1.7s ease-in-out ${i * 140}ms infinite`,
                    }} />
                  ))
                : null}
              {shownQuests.map((quest, i) => (
                <Poster
                  key={quest.id}
                  quest={quest}
                  where={board?.continents.find(c => c.id === quest.workspaceId)?.title ?? quest.workspaceId}
                  onOpen={() => setQuestId(quest.id)}
                  index={i}
                />
              ))}
              {/* A fresh bill is by definition 待领, so the blank sheet hangs
                  only on that board. */}
              {board !== undefined && lane.key === 'open'
                ? <PostTile onClick={() => setPosting(true)} />
                : null}
            </div>
            {shownQuests.length === 0 && board !== undefined ? (
              <div style={{
                fontFamily: BRUSH, fontSize: 13, color: C.inkSoft,
                fontStyle: 'italic', padding: '20px 4px 0', letterSpacing: 1,
              }}>
                {lane.empty}
              </div>
            ) : null}
          </div>
          {posting && board !== undefined
            ? <PostBill continents={board.continents} onClose={() => setPosting(false)} />
            : null}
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
      {/* The rank's device, engraved faintly into the plate itself — the
          register showing off its heraldry without spending any ink. The
          novice's mark is a bare dot, which engraves as a stain, so it stays
          off the plate until he earns a real one. */}
      {rank.name === '见习' ? null : (
        <span aria-hidden style={{
          position: 'absolute', right: 10, top: 2, fontSize: 96, lineHeight: 1,
          fontFamily: TITLE,
          // Etched, not painted: a filled glyph at any opacity reads as a
          // stain on the plate; a hairline stroke with a hollow face reads as
          // line-work cut into it.
          color: 'transparent',
          WebkitTextStroke: '1.5px rgba(201,162,60,.17)',
          pointerEvents: 'none', userSelect: 'none',
        }}>
          {rank.mark}
        </span>
      )}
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
