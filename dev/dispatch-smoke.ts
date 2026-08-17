/**
 * Development smoke plugin for dispatch: sends one real quest out on a real
 * session, sends it back once with review feedback, and accepts it.
 *
 * This costs real model calls. It exists to settle the two assumptions the
 * whole design rests on, which no typecheck can reach:
 *
 *   1. `agentPresets.mount()` and `installModelSelection()` coexist in one
 *      `setup(agentCtx)` hook.
 *   2. `resume()` + the same setup + `followup()` continues a released session.
 *
 * It builds its own adventurer (by copying a shipped preset), its own
 * continent (a temp directory), and removes both afterwards.
 *
 * Load it with:
 *   pnpm dsh web --patch /Users/dyk/opt/project/dsh-rpg/dev/dispatch-smoke.yml
 *
 * @module dev/dispatch-smoke
 */

import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Context } from '@deepseek-ai/cordis'
// Imported for their `Context` augmentations: the smoke reaches `ctx.agentPresets`
// and `ctx.agentDefaultModel` directly, which dispatch itself never does.
import '@deepseek-ai/dsh-agent-presets'
import '@deepseek-ai/dsh-agent'
import { AdventurerId, type QuestId, type QuestStatus } from '../packages/core/src/index.ts'

export const name = 'rpg-dispatch-smoke'
export const inject = ['rpgGuild', 'rpgDispatch', 'workspaceRegistry', 'agentPresets']

/** Copied from this shipped preset — the lightest composition dsh ships. */
const TEMPLATE_PRESET = 'minimal'
const SMOKE_ID = AdventurerId('smoke-blacksmith')
const BOUNTY = 300

let failures = 0

function check(label: string, ok: boolean, detail?: unknown): void {
  if (ok) {
    console.log(`  [PASS] ${label}`)
    return
  }
  failures += 1
  console.error(`  [FAIL] ${label}${detail === undefined ? '' : ` — got ${JSON.stringify(detail)}`}`)
}

/** Poll the board until a quest reaches one of the wanted states, or give up. */
async function waitForStatus(
  ctx: Context,
  questId: QuestId,
  wanted: readonly QuestStatus[],
  timeoutMs = 180_000,
): Promise<QuestStatus> {
  const deadline = Date.now() + timeoutMs
  for (;;) {
    const status = ctx.rpgGuild.getQuest(questId)?.status
    if (status !== undefined && wanted.includes(status)) return status
    if (Date.now() > deadline) {
      throw new Error(`quest ${questId} stayed at ${String(status)}, never reached ${wanted.join('|')}`)
    }
    await new Promise(resolve => setTimeout(resolve, 500))
  }
}

/** Remove whatever a previous run left on the roster and on disk. */
async function purge(ctx: Context): Promise<void> {
  for (const quest of ctx.rpgGuild.listQuests()) {
    if (quest.adventurerId !== SMOKE_ID) continue
    if (quest.status !== 'done' && quest.status !== 'failed') await ctx.rpgGuild.fail(quest.id)
  }
  await ctx.rpgGuild.discharge(SMOKE_ID).catch(() => false)
  await ctx.agentPresets.remove(SMOKE_ID).catch(() => undefined)
}

async function run(ctx: Context): Promise<void> {
  console.log('\n=== rpg-dispatch-smoke: one real quest, start to finish ===')
  await purge(ctx)

  // ── the adventurer: a preset of his own, plus his model ──
  await ctx.agentPresets.copy(TEMPLATE_PRESET, SMOKE_ID, '铁匠老张')
  const preset = await ctx.agentPresets.resolve(SMOKE_ID)
  check('his preset was created and resolves', preset.id === SMOKE_ID && preset.broken === undefined, preset.broken)

  // Use whatever this deployment is actually configured to run, so the smoke
  // works on any machine; the point is that the model is HIS, not inherited.
  const model = ctx.get('agentDefaultModel')?.currentSelection()
  if (model === undefined) throw new Error('no default model selection to borrow for the smoke adventurer')
  await ctx.rpgGuild.enlist(SMOKE_ID, {
    provider: model.provider,
    model: model.model,
    ...model.reasoningEffort === undefined ? {} : { reasoningEffort: String(model.reasoningEffort) },
  })
  console.log(`  (running on ${model.provider}/${model.model})`)

  // ── the continent: a throwaway directory ──
  const dir = await mkdtemp(join(tmpdir(), 'rpg-smoke-'))
  const continent = await ctx.workspaceRegistry.create(dir, `试炼之地 ${Date.now()}`)
  check('continent registered', continent.path.length > 0)

  let questId: QuestId | undefined
  try {
    // ── post, assign, set out ──
    const quest = await ctx.rpgGuild.post({
      title: '回一个词',
      brief: 'Reply with exactly the single word: pong. Do not use any tools.',
      bounty: BOUNTY,
      workspaceId: continent.id,
    })
    questId = quest.id
    await ctx.rpgGuild.assign(quest.id, SMOKE_ID)

    console.log('  … sending him out (real model call)')
    const active = await ctx.rpgDispatch.setOut(quest.id)
    check('quest went active', active.status === 'active', active.status)
    check('quest carries its session', active.sessionId !== undefined)

    // ── ASSUMPTION 1: mount + installModelSelection coexisted ──
    check('ASSUMPTION 1 — preset mounted and model bound in one setup', active.sessionId !== undefined)

    // The session must belong to the continent, which means its header cwd
    // passed attachSession's canonical-path check.
    const attached = ctx.workspaceRegistry.get(continent.id)?.sessionIds ?? []
    check('session is on the continent ledger', attached.includes(active.sessionId as never), [...attached])

    console.log('  … waiting for him to hand in')
    const delivered = await waitForStatus(ctx, quest.id, ['review'])
    check('turn end handed the quest in for review', delivered === 'review', delivered)

    // ── ASSUMPTION 2: resume + re-setup + followup continues him ──
    console.log('  … sending it back with review feedback (resume + real model call)')
    const reworked = await ctx.rpgDispatch.sendBack(
      quest.id,
      'Now reply with exactly the single word: pong2.',
    )
    check('ASSUMPTION 2 — released session resumed and took feedback', reworked.status === 'active', reworked.status)
    check('rework was counted', reworked.reworkCount === 1, reworked.reworkCount)
    check('rework reused the same session', reworked.sessionId === active.sessionId)

    const thread = ctx.rpgGuild.listComments(quest.id)
    check('feedback was recorded as a rework comment', thread.length === 1 && thread[0]?.kind === 'rework', thread.length)

    const redelivered = await waitForStatus(ctx, quest.id, ['review'])
    check('second hand-in reached review', redelivered === 'review', redelivered)

    // ── accept and pay ──
    const settled = await ctx.rpgGuild.accept(quest.id)
    check('accepted', settled.status === 'done', settled.status)
    check('bounty paid', ctx.rpgGuild.getAdventurer(SMOKE_ID)?.gold === BOUNTY)
  } finally {
    if (questId !== undefined) {
      const status = ctx.rpgGuild.getQuest(questId)?.status
      if (status !== undefined && status !== 'done' && status !== 'failed') {
        await ctx.rpgGuild.fail(questId).catch(() => undefined)
      }
    }
    await purge(ctx)
    await ctx.workspaceRegistry.delete(continent.id).catch(() => false)
    await rm(dir, { recursive: true, force: true }).catch(() => undefined)
  }

  console.log(
    failures === 0
      ? '=== rpg-dispatch-smoke: ALL PASS ===\n'
      : `=== rpg-dispatch-smoke: ${failures} FAILURE(S) ===\n`,
  )
}

export function apply(ctx: Context): void {
  void run(ctx).catch((error: unknown) => {
    console.error('=== rpg-dispatch-smoke: THREW ===')
    console.error(error)
  })
}
