/**
 * Development smoke plugin for the roster: recruits an adventurer from a
 * form, reconfigures him, proves the hand-edit escape hatch holds, and sends
 * him out on one real quest to show the generated preset actually composes.
 *
 * Costs one real model call.
 *
 *   pnpm dsh web --patch /Users/dyk/opt/project/dsh-rpg/dev/roster-smoke.yml
 *
 * @module dev/roster-smoke
 */

import { mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import type { Context } from '@deepseek-ai/cordis'
import '@deepseek-ai/dsh-agent-presets'
import '@deepseek-ai/dsh-agent'
import { AdventurerId, type QuestId, type QuestStatus } from '../packages/core/src/index.ts'
import { HandEditedPresetError } from '../packages/roster/src/index.ts'

export const name = 'rpg-roster-smoke'
export const inject = ['rpgGuild', 'rpgRoster', 'rpgDispatch', 'workspaceRegistry', 'agentPresets']

const SMOKE_ID = AdventurerId('smoke-scribe')

let failures = 0

function check(label: string, ok: boolean, detail?: unknown): void {
  if (ok) {
    console.log(`  [PASS] ${label}`)
    return
  }
  failures += 1
  console.error(`  [FAIL] ${label}${detail === undefined ? '' : ` — got ${JSON.stringify(detail)}`}`)
}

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
    if (Date.now() > deadline) throw new Error(`quest stalled at ${String(status)}`)
    await new Promise(resolve => setTimeout(resolve, 500))
  }
}

async function purge(ctx: Context): Promise<void> {
  for (const quest of ctx.rpgGuild.listQuests()) {
    if (quest.adventurerId !== SMOKE_ID) continue
    if (quest.status !== 'done' && quest.status !== 'failed') await ctx.rpgGuild.fail(quest.id)
  }
  await ctx.rpgGuild.discharge(SMOKE_ID).catch(() => false)
  await ctx.agentPresets.remove(SMOKE_ID).catch(() => undefined)
}

async function run(ctx: Context): Promise<void> {
  console.log('\n=== rpg-roster-smoke: recruiting from a form ===')
  await purge(ctx)

  const model = ctx.get('agentDefaultModel')?.currentSelection()
  if (model === undefined) throw new Error('no default model selection to borrow')

  // ── recruit ──
  const recruited = await ctx.rpgRoster.recruit(SMOKE_ID, {
    name: '书记官小李',
    description: '负责把事情写清楚。',
    persona: 'You are a terse scribe. Answer in as few words as possible.',
    model: { provider: model.provider, model: model.model },
    skills: [{
      name: 'terse-notes',
      content: '---\nname: terse-notes\ndescription: How to take notes tersely.\n---\n\nKeep every note under ten words.\n',
    }],
  })
  check('recruited with his display name', recruited.name === '书记官小李', recruited.name)
  check('description came back from preset.yml', recruited.description === '负责把事情写清楚。', recruited.description)
  check('his preset is usable', recruited.unusable === undefined, recruited.unusable)
  check('roster still owns his assembly', !recruited.handEdited)
  check('standings start empty', recruited.gold === 0 && recruited.completed === 0)

  // ── what actually landed on disk ──
  const preset = await ctx.agentPresets.resolve(SMOKE_ID)
  const dir = dirname(preset.path)
  const assembly = await readFile(preset.path, 'utf8')
  check('assembly carries the generation marker', assembly.startsWith('# @generated dsh-rpg-roster'))
  check('persona row carries his instruction', assembly.includes('terse scribe'))
  check('assembly declares no isolate realm', !assembly.includes('isolate:'))
  const skill = await stat(join(dir, 'skills', 'terse-notes', 'SKILL.md')).catch(() => undefined)
  check('his skill landed in his own preset directory', skill !== undefined)

  // ── reconfigure ──
  const reconfigured = await ctx.rpgRoster.reconfigure(SMOKE_ID, {
    name: '书记官小李',
    persona: 'You are a terse scribe. Reply with exactly one word.',
    model: { provider: model.provider, model: model.model },
    mcpServers: [{
      transport: 'stdio',
      serverName: 'notes',
      command: 'echo',
      args: ['hello'],
    }],
  })
  check('reconfigure kept him usable', reconfigured.unusable === undefined, reconfigured.unusable)
  const rewritten = await readFile(preset.path, 'utf8')
  check('persona was rewritten', rewritten.includes('exactly one word'))
  check('an MCP row was added', rewritten.includes('dsh-mcp-client') && rewritten.includes('serverName: notes'))
  const droppedSkill = await stat(join(dir, 'skills', 'terse-notes')).catch(() => undefined)
  check('a skill dropped from the form disappeared', droppedSkill === undefined)

  // ── the escape hatch ──
  await writeFile(preset.path, `# mine now\n${rewritten}`, 'utf8')
  const takenOver = await ctx.rpgRoster.read(SMOKE_ID)
  check('a hand-edited assembly is reported as such', takenOver?.handEdited === true)
  let refused = false
  try {
    await ctx.rpgRoster.reconfigure(SMOKE_ID, {
      name: 'clobbered',
      persona: 'clobbered',
      model: { provider: model.provider, model: model.model },
    })
  } catch (error: unknown) {
    refused = error instanceof HandEditedPresetError
  }
  check('the form refuses to overwrite a hand-managed assembly', refused)
  const survived = await readFile(preset.path, 'utf8')
  check('his hand-edited file survived untouched', survived.startsWith('# mine now'))

  // Hand the file back so the rest of the smoke exercises the generated path.
  await writeFile(preset.path, rewritten, 'utf8')

  // ── does the generated preset actually compose and run? ──
  const workdir = await mkdtemp(join(tmpdir(), 'rpg-roster-'))
  const continent = await ctx.workspaceRegistry.create(workdir, `抄写间 ${Date.now()}`)
  let questId: QuestId | undefined
  try {
    const quest = await ctx.rpgGuild.post({
      title: '一个词',
      brief: 'Reply with exactly the single word: ok.',
      bounty: 50,
      workspaceId: continent.id,
    })
    questId = quest.id
    await ctx.rpgGuild.assign(quest.id, SMOKE_ID)
    console.log('  … sending him out on his generated preset (real model call)')
    await ctx.rpgDispatch.setOut(quest.id)
    const delivered = await waitForStatus(ctx, quest.id, ['review'])
    check('a roster-generated preset composes and runs', delivered === 'review', delivered)
    await ctx.rpgGuild.accept(quest.id)
    check('bounty paid', ctx.rpgGuild.getAdventurer(SMOKE_ID)?.gold === 50)
  } finally {
    if (questId !== undefined) {
      const status = ctx.rpgGuild.getQuest(questId)?.status
      if (status !== undefined && status !== 'done' && status !== 'failed') {
        await ctx.rpgGuild.fail(questId).catch(() => undefined)
      }
    }
    await ctx.workspaceRegistry.delete(continent.id).catch(() => false)
    await rm(workdir, { recursive: true, force: true }).catch(() => undefined)
  }

  // ── the reclaim: edit an MCP-carrying adventurer, then send him out AGAIN ──
  // Before mounts were reclaimed this failed outright: the edited composition
  // opened a second live generation and its MCP serverName collided with the
  // first, permanently, until the process restarted.
  const afterEdit = await ctx.rpgRoster.reconfigure(SMOKE_ID, {
    name: '书记官小李',
    persona: 'You are a terse scribe. Reply with exactly the single word: two.',
    model: { provider: model.provider, model: model.model },
    mcpServers: [{
      transport: 'stdio',
      serverName: 'notes',
      command: 'echo',
      args: ['hello'],
    }],
  })
  check('edit after a dispatch needs no restart', afterEdit.pendingRestart === undefined, afterEdit.pendingRestart)

  const workdir2 = await mkdtemp(join(tmpdir(), 'rpg-roster2-'))
  const continent2 = await ctx.workspaceRegistry.create(workdir2, `抄写间二 ${Date.now()}`)
  let quest2Id: QuestId | undefined
  try {
    const quest2 = await ctx.rpgGuild.post({
      title: '再来一次',
      brief: 'Reply with exactly the single word: two.',
      bounty: 20,
      workspaceId: continent2.id,
    })
    quest2Id = quest2.id
    await ctx.rpgGuild.assign(quest2.id, SMOKE_ID)
    console.log('  … re-dispatching him after an MCP edit (real model call)')
    await ctx.rpgDispatch.setOut(quest2.id)
    const done2 = await waitForStatus(ctx, quest2.id, ['review'])
    check('an edited MCP adventurer re-dispatches in the same process', done2 === 'review', done2)
    await ctx.rpgGuild.accept(quest2.id)
  } finally {
    if (quest2Id !== undefined) {
      const status = ctx.rpgGuild.getQuest(quest2Id)?.status
      if (status !== undefined && status !== 'done' && status !== 'failed') {
        await ctx.rpgGuild.fail(quest2Id).catch(() => undefined)
      }
    }
    await ctx.workspaceRegistry.delete(continent2.id).catch(() => false)
    await rm(workdir2, { recursive: true, force: true }).catch(() => undefined)
  }

  // ── dismiss ──
  await ctx.rpgRoster.dismiss(SMOKE_ID)
  check('dismissed from the guild', ctx.rpgGuild.getAdventurer(SMOKE_ID) === undefined)
  const presetGone = await stat(dir).catch(() => undefined)
  check('his preset directory is gone', presetGone === undefined)

  await purge(ctx)
  console.log(
    failures === 0
      ? '=== rpg-roster-smoke: ALL PASS ===\n'
      : `=== rpg-roster-smoke: ${failures} FAILURE(S) ===\n`,
  )
}

export function apply(ctx: Context): void {
  void run(ctx).catch((error: unknown) => {
    console.error('=== rpg-roster-smoke: THREW ===')
    console.error(error)
  })
}
