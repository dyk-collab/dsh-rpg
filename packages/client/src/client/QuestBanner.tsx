/**
 * The quest bill, shown inside its own conversation.
 *
 * This is what makes the chat part of the guild rather than a chat that merely
 * got repainted: when the open session belongs to a quest, its bill and its
 * review controls sit at the top of the transcript, so accepting a delivery
 * happens while reading the delivery.
 *
 * It rides `conversation.session.header.actions` — a LIST seat, so it is added
 * beside dsh's own header controls rather than replacing them. Rewriting the
 * transcript itself would mean taking the single-occupant `conversation` seat
 * and reimplementing every tool, markdown and diff renderer with it; the bill
 * is the part that actually belongs to the guild.
 *
 * Drawn as the same pinned parchment scrap as the board's posters, so a quest
 * looks like ONE object that travels from the board into the conversation —
 * which is also why it stays paper while everything around it turned to stone.
 *
 * @module dsh-rpg-client/client/QuestBanner
 */

import { useState, type CSSProperties, type ReactElement } from 'react'
import { call } from './api.ts'
import { act, useHall } from './store.ts'
import { BRUSH, HAND } from './theme.ts'
import { agedPaper, C, Gold, InkStamp, MagicSeal, Pin } from './rpg.tsx'

const TONE: Record<string, { label: string; tone: string }> = {
  assigned: { label: '已委派', tone: C.steel },
  active: { label: '远征中', tone: C.moss },
  review: { label: '待验收', tone: C.wax },
  done: { label: '已结案', tone: C.paperSoft },
  failed: { label: '折戟', tone: C.paperSoft },
}

/** Controls drawn ON the scrap, so they take the paper's ink, not the app's. */
const chip: CSSProperties = {
  padding: '3px 10px', fontSize: 11, fontFamily: BRUSH, letterSpacing: 1,
  color: C.paperInk, background: 'transparent',
  border: '1px solid rgba(96,66,22,.45)', borderRadius: 2, cursor: 'pointer',
}

/** Props the framework session kit supplies. */
export interface QuestBannerProps {
  sessionId: string
}

export function QuestBanner({ sessionId }: QuestBannerProps): ReactElement | null {
  const { board } = useHall()
  const [feedback, setFeedback] = useState('')
  const [open, setOpen] = useState(false)

  // An ordinary chat has no bill; only a quest's own session shows one.
  const quest = board?.quests.find(entry => entry.sessionId === sessionId)
  if (quest === undefined) return null

  const who = board?.adventurers.find(entry => entry.id === quest.adventurerId)
  const state = TONE[quest.status] ?? { label: quest.status, tone: C.inkFaint }
  const reviewing = quest.status === 'review'

  return (
    <div style={{
      position: 'relative',
      display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap',
      padding: '6px 12px',
      background: C.paper, backgroundImage: agedPaper(quest.id), color: C.paperInk,
      border: '1px solid rgba(0,0,0,.4)', borderLeft: `3px solid ${state.tone}`,
      borderRadius: 2, maxWidth: '100%',
      boxShadow: `inset 0 0 0 1px ${C.goldDim}, 0 2px 6px rgba(0,0,0,.4)`,
      fontFamily: BRUSH,
    }}>
      <Pin />
      <span style={{ fontFamily: HAND, fontSize: 15, letterSpacing: .5, color: C.paperInk }}>{quest.title}</span>
      <span style={{ fontSize: 11, color: state.tone, letterSpacing: 1 }}>{state.label}</span>
      <Gold amount={quest.bounty} size={11} />
      {who === undefined ? null : <span style={{ fontSize: 11, color: C.paperSoft }}>{who.name}</span>}
      {quest.reworkCount > 0
        ? <span style={{ fontSize: 11, color: C.paperSoft }}>返工 {quest.reworkCount}</span>
        : null}
      {quest.status === 'done' ? <MagicSeal char="验" size={34} tilt={-9} /> : null}
      {reviewing ? <InkStamp char="验" size={19} /> : null}

      {!reviewing ? null : !open ? (
        <button type="button" style={{ ...chip, color: C.wax }} onClick={() => setOpen(true)}>
          ⬤ 验收
        </button>
      ) : (
        <>
          <input
            value={feedback}
            placeholder="评审意见…"
            onChange={e => setFeedback(e.target.value)}
            style={{
              ...chip, cursor: 'text', minWidth: 180, flex: 1,
              background: 'rgba(255,255,255,.28)', boxShadow: 'inset 0 1px 3px rgba(60,42,16,.28)',
            }}
          />
          <button
            type="button"
            style={chip}
            disabled={feedback === ''}
            title="只入卷宗，永远不会送到他眼前"
            onClick={() => void act(() => call('quest.note', { questId: quest.id, body: feedback }))}
          >
            批注
          </button>
          {/* Ordinary user feedback — nothing that tells him he is in a game. */}
          <button
            type="button"
            style={chip}
            disabled={feedback === ''}
            title="送回给他继续做，上下文完整保留"
            onClick={() => void act(async () => {
              await call('quest.sendBack', { questId: quest.id, body: feedback })
              setFeedback('')
              setOpen(false)
            })}
          >
            打回
          </button>
          <button
            type="button"
            // Wax, not the app's primary blue: paying a bounty is the one act
            // on this strip that moves money, and it should look sealed.
            style={{
              ...chip, color: '#f6ecd8', background: C.wax,
              border: '1px solid rgba(0,0,0,.45)',
              boxShadow: 'inset 0 1px 0 rgba(255,255,255,.2), 0 2px 4px rgba(0,0,0,.4)',
              textShadow: '0 1px 1px rgba(0,0,0,.45)',
            }}
            onClick={() => void act(async () => {
              await call('quest.accept', { questId: quest.id })
              setOpen(false)
            })}
          >
            验收发赏
          </button>
        </>
      )}
    </div>
  )
}
