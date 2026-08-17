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
 * @module dsh-rpg-client/client/QuestBanner
 */

import { useState, type CSSProperties, type ReactElement } from 'react'
import { call } from './api.ts'
import { act, useHall } from './store.ts'
import { DISPLAY } from './theme.ts'

const V = {
  paper: 'var(--dsw-alias-bg-layer-2)',
  rule: 'var(--dsw-alias-border-l2)',
  ink: 'var(--dsw-alias-label-primary)',
  inkFaint: 'var(--dsw-alias-label-tertiary)',
  brass: 'var(--dsw-alias-state-warn-primary)',
  wax: 'var(--dsw-alias-state-error-primary)',
  moss: 'var(--dsw-alias-state-success-primary)',
}

const TONE: Record<string, { label: string; tone: string }> = {
  assigned: { label: '已委派', tone: V.inkFaint },
  active: { label: '远征中', tone: V.moss },
  review: { label: '待验收', tone: V.wax },
  done: { label: '已结案', tone: V.inkFaint },
  failed: { label: '折戟', tone: V.inkFaint },
}

const chip: CSSProperties = {
  padding: '3px 9px', fontSize: 11, fontFamily: 'inherit',
  color: V.ink, background: 'transparent',
  border: `1px solid ${V.rule}`, borderRadius: 3, cursor: 'pointer',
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
  const state = TONE[quest.status] ?? { label: quest.status, tone: V.inkFaint }
  const reviewing = quest.status === 'review'

  return (
    <div style={{
      display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap',
      padding: '5px 10px', background: V.paper,
      border: `1px solid ${V.rule}`, borderLeft: `3px solid ${state.tone}`,
      borderRadius: 3, maxWidth: '100%',
    }}>
      <span style={{ fontFamily: DISPLAY, fontSize: 13, color: V.ink }}>{quest.title}</span>
      <span style={{ fontSize: 11, color: state.tone }}>{state.label}</span>
      <span style={{ fontSize: 11, color: V.brass, fontVariantNumeric: 'tabular-nums' }}>
        ◈ {quest.bounty}
      </span>
      {who === undefined ? null : <span style={{ fontSize: 11, color: V.inkFaint }}>{who.name}</span>}
      {quest.reworkCount > 0
        ? <span style={{ fontSize: 11, color: V.inkFaint }}>返工 {quest.reworkCount}</span>
        : null}

      {!reviewing ? null : !open ? (
        <button type="button" style={{ ...chip, color: V.wax }} onClick={() => setOpen(true)}>
          ⬤ 验收
        </button>
      ) : (
        <>
          <input
            value={feedback}
            placeholder="评审意见…"
            onChange={e => setFeedback(e.target.value)}
            style={{ ...chip, cursor: 'text', minWidth: 180, flex: 1 }}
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
            style={{ ...chip, color: V.wax }}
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
