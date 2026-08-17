/**
 * Development smoke plugin: drives the guild service through one full quest
 * life against the REAL storage backend.
 *
 * This is not a unit test. Its job is to prove that the domain actually opens
 * against dsh's storage stack, that the state machine holds, and that the
 * derived standings agree with the ledger — none of which a typecheck shows.
 *
 * It discharges its adventurer and settles anything left open, so a rerun
 * starts clean. It does NOT delete settled quests: they are history, and the
 * service has no delete. Reruns therefore leave rows behind in
 * `~/.dsh/storages/rpg_guild.json` — a dev artifact, harmless, and cleared by
 * deleting that file.
 *
 * Load it with:
 *   pnpm dsh web --patch /Users/dyk/opt/project/dsh-rpg/dev/cordis.yml
 *
 * @module dev/smoke
 */

import type { Context } from '@deepseek-ai/cordis'
import { AdventurerId, IllegalTransitionError, type QuestId } from '../packages/core/src/index.ts'

export const name = 'rpg-smoke'
export const inject = ['rpgGuild']

/** A fixed id so a rerun after a crash cleans up the previous attempt. */
const SMOKE_ID = AdventurerId('smoke-adventurer')
const BOUNTY = 250

let failures = 0

function check(label: string, ok: boolean, detail?: unknown): void {
  if (ok) {
    console.log(`  [PASS] ${label}`)
    return
  }
  failures += 1
  console.error(`  [FAIL] ${label}${detail === undefined ? '' : ` — got ${JSON.stringify(detail)}`}`)
}

/** Settle anything still open and discharge the adventurer, so a rerun can re-enlist him. */
async function cleanup(ctx: Context, questIds: QuestId[]): Promise<void> {
  for (const questId of questIds) {
    const quest = ctx.rpgGuild.getQuest(questId)
    if (quest !== undefined && quest.status !== 'done' && quest.status !== 'failed') {
      await ctx.rpgGuild.fail(questId)
    }
  }
  await ctx.rpgGuild.discharge(SMOKE_ID).catch(() => false)
}

async function run(ctx: Context): Promise<void> {
  const guild = ctx.rpgGuild
  const posted: QuestId[] = []
  console.log('\n=== rpg-smoke: guild service round trip ===')

  // Clear a previous run's adventurer before re-enlisting under the same id.
  const stale = guild.listQuests()
    .filter(entry => entry.adventurerId === SMOKE_ID)
    .map(entry => entry.id)
  await cleanup(ctx, stale)

  // ── enlist ──
  const enlisted = await guild.enlist(SMOKE_ID, { provider: 'deepseek', model: 'deepseek-chat' })
  check('enlist returns zeroed standings', enlisted.gold === 0 && enlisted.completed === 0)
  check('enlisted adventurer is on the roster', guild.getAdventurer(SMOKE_ID) !== undefined)

  // ── post ──
  const quest = await guild.post({
    title: '试炼任务',
    brief: 'Reply with the single word: pong.',
    bounty: BOUNTY,
    workspaceId: 'smoke-continent',
  })
  posted.push(quest.id)
  check('posted quest starts open and unassigned', quest.status === 'open' && quest.adventurerId === undefined)

  // ── the illegal move: delivering something nobody has taken ──
  let refused = false
  try {
    await guild.markDelivered(quest.id)
  } catch (error: unknown) {
    refused = error instanceof IllegalTransitionError
  }
  check('open quest refuses to be delivered', refused)

  // ── assign and set out ──
  await guild.assign(quest.id, SMOKE_ID)
  const active = await guild.markActive(quest.id, 'session-smoke-1')
  check('assigned quest sets out as active', active.status === 'active', active.status)
  check('first outing is not counted as a rework', active.reworkCount === 0, active.reworkCount)

  // ── deliver, then review ──
  await guild.markDelivered(quest.id)
  await guild.addComment(quest.id, 'note', '整体思路对。')
  await guild.addComment(quest.id, 'rework', '边界情况没覆盖，补一下。')
  const thread = guild.listComments(quest.id)
  check('review thread holds both comment kinds', thread.length === 2 && thread[0]?.kind === 'note', thread.length)

  // ── send back, then deliver again ──
  const reworked = await guild.markActive(quest.id, 'session-smoke-1')
  check('rework returns the quest to active', reworked.status === 'active', reworked.status)
  check('rework is counted', reworked.reworkCount === 1, reworked.reworkCount)
  await guild.markDelivered(quest.id)

  // ── accept and settle ──
  const settled = await guild.accept(quest.id)
  check('accepted quest is done', settled.status === 'done', settled.status)
  check('settled quest is stamped', settled.settledAt !== undefined)

  const paid = guild.getAdventurer(SMOKE_ID)
  check('bounty reached the purse', paid?.gold === BOUNTY, paid?.gold)
  check('completion is counted', paid?.completed === 1, paid?.completed)
  check('nothing is left in progress', paid?.inProgress === 0, paid?.inProgress)

  const entries = guild.listLedger(SMOKE_ID)
  check('ledger holds exactly one payout', entries.length === 1, entries.length)
  check('payout carries its session anchor', entries[0]?.sessionId === 'session-smoke-1', entries[0]?.sessionId)

  // ── settlement is idempotent, not repeatable ──
  let secondPayRefused = false
  try {
    await guild.accept(quest.id)
  } catch (error: unknown) {
    secondPayRefused = error instanceof IllegalTransitionError
  }
  check('a settled quest refuses a second payout', secondPayRefused)
  check('purse did not grow', guild.getAdventurer(SMOKE_ID)?.gold === BOUNTY)

  // ── discharge is blocked while busy ──
  const busyQuest = await guild.post({
    title: '未竟之事',
    brief: 'unfinished',
    bounty: 10,
    workspaceId: 'smoke-continent',
  })
  posted.push(busyQuest.id)
  await guild.assign(busyQuest.id, SMOKE_ID)
  let dischargeRefused = false
  try {
    await guild.discharge(SMOKE_ID)
  } catch {
    dischargeRefused = true
  }
  check('discharge is refused while he is still out', dischargeRefused)

  await cleanup(ctx, posted)
  check('discharged after his quests settled', guild.getAdventurer(SMOKE_ID) === undefined)

  console.log(
    failures === 0
      ? '=== rpg-smoke: ALL PASS ===\n'
      : `=== rpg-smoke: ${failures} FAILURE(S) ===\n`,
  )
}

export function apply(ctx: Context): void {
  void run(ctx).catch((error: unknown) => {
    console.error('=== rpg-smoke: THREW ===')
    console.error(error)
  })
}
