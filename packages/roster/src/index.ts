/**
 * `ctx.rpgRoster` — recruiting and reconfiguring adventurers from a form.
 *
 * An adventurer is a preset directory plus a guild record. This service owns
 * the directory half: it creates one through dsh's own authoring seam, then
 * generates its composition, display metadata and skills from a profile.
 *
 * It generates and never parses back. The escape hatch — take the file over by
 * hand, and the form leaves it alone forever — is enforced by a marker line
 * rather than by trying to merge two authors' intentions.
 *
 * @module dsh-rpg-roster
 */

import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { Service, type Context } from '@deepseek-ai/cordis'
import {
  COMPOSITION_FILE,
  METADATA_FILE,
  livePresetMounts,
  readPresetMetadata,
  renderPresetMetadata,
} from '@deepseek-ai/dsh-agent-presets'
import { ADVENTURER_ID_RE, AdventurerId, InvalidAdventurerIdError } from 'dsh-rpg-core'
import { isRosterGenerated, renderAssembly } from './assembly.ts'
import { HandEditedPresetError, RosterNotAuthorableError, TemplateMissingError } from './errors.ts'
import type { AdventurerInput, AdventurerProfile, SkillInput } from './types.ts'

declare module '@deepseek-ai/cordis' {
  interface Context {
    /** Recruits adventurers: their preset directory plus their guild record. */
    rpgRoster: RosterService
  }
}

/** Composition entry for the roster. */
export interface Config {
  /**
   * The preset a new adventurer's directory is copied from.
   *
   * Copying is dsh's only authoring write, and it buys the id validation,
   * cross-root collision refusal and owner-only permissions we would
   * otherwise reimplement. The copied composition is then replaced wholesale,
   * so this template supplies the directory, not the contents.
   */
  template?: string
}

/** Directory holding a preset's own skills, relative to the preset root. */
const SKILLS_DIR = 'skills'

export class RosterService extends Service {
  static inject = ['rpgGuild', 'agentPresets', 'agents']

  private readonly template: string

  /**
   * Adventurers whose composition changed while their old mount could not be
   * reclaimed. In-memory on purpose: it describes this process's mount table,
   * and a restart — the very thing it asks for — makes it false.
   */
  private readonly pendingRestart = new Set<string>()

  constructor(ctx: Context, config: Config = {}) {
    super(ctx, 'rpgRoster')
    this.template = config.template ?? 'minimal'
  }

  /**
   * Every adventurer, guild record joined with the display text from his preset.
   *
   * An adventurer whose preset is missing or broken is still listed, carrying
   * the reason in {@link AdventurerProfile.unusable} — hiding him would leave
   * his id occupied with nothing on screen to act on.
   * @returns one profile per enlisted adventurer.
   */
  async list(): Promise<AdventurerProfile[]> {
    return await Promise.all(
      this.ctx.rpgGuild.listAdventurers().map(record => this.profileFor(record)),
    )
  }

  /**
   * Read one adventurer's profile.
   * @param id - his id.
   * @returns his profile, or `undefined` when nobody by that id is enlisted.
   */
  async read(id: AdventurerId): Promise<AdventurerProfile | undefined> {
    const record = this.ctx.rpgGuild.getAdventurer(id)
    return record === undefined ? undefined : await this.profileFor(record)
  }

  /**
   * Recruit an adventurer: create his preset directory, write his composition,
   * and enlist him.
   *
   * The directory is created first because it is the half that can collide;
   * a failure after that point removes it again rather than leaving a preset
   * no guild record explains.
   * @param id - his id, which becomes his preset directory name.
   * @param input - his name, description, persona, model, skills and MCP servers.
   * @returns his fresh profile.
   * @throws {InvalidAdventurerIdError} when the id cannot be a directory name.
   * @throws {RosterNotAuthorableError} when no writable preset root exists.
   * @throws {TemplateMissingError} when the configured template is gone.
   */
  async recruit(id: AdventurerId, input: AdventurerInput): Promise<AdventurerProfile> {
    if (!ADVENTURER_ID_RE.test(id)) throw new InvalidAdventurerIdError(id)
    if (!this.ctx.agentPresets.authorable) throw new RosterNotAuthorableError()
    await this.ctx.agentPresets.resolve(this.template).catch(() => {
      throw new TemplateMissingError(this.template)
    })

    await this.ctx.agentPresets.copy(this.template, id, input.name)
    try {
      await this.writeProfile(id, input)
      await this.ctx.rpgGuild.enlist(id, input.model)
    } catch (error: unknown) {
      // A preset directory with no guild record behind it is unexplainable on
      // any surface, so the half that succeeded is undone.
      await this.ctx.agentPresets.remove(id).catch(() => undefined)
      throw error
    }
    return await this.requireProfile(id)
  }

  /**
   * Rewrite an adventurer's composition and model from a fresh profile.
   *
   * Refuses when his assembly file no longer carries the generation marker:
   * that file has been taken over by hand, and overwriting it would discard
   * somebody's deliberate work.
   *
   * Quests he is already out on keep the composition they started under; this
   * reaches his next assignment (and any rework that resumes afterwards).
   * @param id - the adventurer to reconfigure.
   * @param input - his complete new profile.
   * @returns his updated profile.
   * @throws {HandEditedPresetError} when his assembly is hand-managed.
   */
  async reconfigure(id: AdventurerId, input: AdventurerInput): Promise<AdventurerProfile> {
    const preset = await this.ctx.agentPresets.resolve(id)
    const existing = await readFile(preset.path, 'utf8').catch(() => '')
    if (existing !== '' && !isRosterGenerated(existing)) {
      throw new HandEditedPresetError(id, preset.path)
    }
    await this.writeProfile(id, input)
    await this.ctx.rpgGuild.setModel(id, input.model)
    await this.reclaim(id)
    return await this.requireProfile(id)
  }

  /**
   * Dismiss an adventurer: strike him from the guild, then delete his preset.
   *
   * The guild write goes first because it is the one that refuses while he is
   * still out on a quest — deleting his preset first would strand those.
   * @param id - the adventurer to dismiss.
   * @returns `true` when he was enlisted and is now gone.
   */
  async dismiss(id: AdventurerId): Promise<boolean> {
    const discharged = await this.ctx.rpgGuild.discharge(id)
    await this.ctx.agentPresets.remove(id).catch(() => undefined)
    // Deleting the directory does not stop what it started. His MCP servers
    // are live subprocesses held by a standing mount that outlives the files,
    // so a dismissal that skipped this would leak them for the process's life.
    await this.reclaim(id)
    this.pendingRestart.delete(id)
    return discharged
  }

  // ── internals ──────────────────────────────────────────────────────────────

  /**
   * Tear down every standing mount of one preset so the next dispatch composes
   * a fresh one.
   *
   * This exists because dsh does not reclaim a superseded generation yet — its
   * own source carries the TODO, noting it needs a joined-agent count it does
   * not keep. Without reclaiming, an edited composition mounts a SECOND live
   * generation beside the first, and an MCP row then fails on a `serverName`
   * that is unique among live instances. Persona, skill and tool rows have no
   * such uniqueness, which is why only MCP shows the symptom.
   *
   * The guard is the one dsh's TODO names: never tear down a composition an
   * agent is still joined to. That covers our own quests and any ordinary
   * session a user opened on this preset through dsh's own picker, since
   * adventurers appear in it like any other preset.
   *
   * Disposing the CURRENT generation is safe here only because every caller
   * has just rewritten (or deleted) the composition file: its stamp is now
   * stale, so dsh's next mount takes the supersede branch and builds a new one
   * rather than handing out the record we just disposed.
   *
   * @param id - the preset whose mounts to reclaim.
   * @returns true when nothing of his is left mounted.
   */
  private async reclaim(id: AdventurerId): Promise<boolean> {
    const joined = this.ctx.agents.list().some(
      agent => this.ctx.agentPresets.composedPreset(agent.ctx) === id,
    )
    if (joined) {
      this.pendingRestart.add(id)
      return false
    }
    for (const mount of livePresetMounts()) {
      if (mount.presetId === id) await mount.fiber.dispose()
    }
    this.pendingRestart.delete(id)
    return true
  }

  /** Write the composition, display metadata and skills of one adventurer. */
  private async writeProfile(id: AdventurerId, input: AdventurerInput): Promise<void> {
    const preset = await this.ctx.agentPresets.resolve(id)
    const directory = dirname(preset.path)

    await writeFile(preset.path, renderAssembly(input.persona, input.mcpServers ?? []), 'utf8')

    // `renderPresetMetadata` answers undefined when there is no display text
    // worth storing. Removing the file then is the honest write: leaving the
    // old one behind would show a name the profile no longer claims.
    const metadata = renderPresetMetadata({
      name: input.name,
      ...input.description === undefined ? {} : { description: input.description },
    })
    const metadataPath = join(directory, METADATA_FILE)
    if (metadata === undefined) {
      await rm(metadataPath, { force: true })
    } else {
      await writeFile(metadataPath, metadata, 'utf8')
    }

    await this.writeSkills(directory, input.skills ?? [])
  }

  /**
   * Replace the preset's own skills directory.
   *
   * Replaced wholesale rather than merged: the form states the complete set,
   * so a skill dropped from it must disappear rather than linger as a file
   * nothing on screen accounts for.
   */
  private async writeSkills(directory: string, skills: readonly SkillInput[]): Promise<void> {
    const root = join(directory, SKILLS_DIR)
    await rm(root, { recursive: true, force: true })
    if (skills.length === 0) return
    for (const skill of skills) {
      const dir = join(root, skill.name)
      await mkdir(dir, { recursive: true, mode: 0o700 })
      await writeFile(join(dir, 'SKILL.md'), skill.content, { encoding: 'utf8', mode: 0o600 })
    }
  }

  /** Join one guild record with the display text and health of its preset. */
  private async profileFor(
    record: ReturnType<Context['rpgGuild']['listAdventurers']>[number],
  ): Promise<AdventurerProfile> {
    const id = record.id
    let name = id as string
    let description: string | undefined
    let unusable: string | undefined
    let handEdited = false

    try {
      const preset = await this.ctx.agentPresets.resolve(id)
      if (preset.broken !== undefined) unusable = preset.broken
      const directory = dirname(preset.path)
      const meta = await readPresetMetadata(directory)
      name = meta.name ?? id
      description = meta.description
      const composition = await readFile(join(directory, COMPOSITION_FILE), 'utf8').catch(() => '')
      handEdited = composition !== '' && !isRosterGenerated(composition)
    } catch (error: unknown) {
      unusable = `his preset could not be resolved: ${String(error)}`
    }

    return {
      id,
      name,
      description,
      model: record.model,
      gold: record.gold,
      completed: record.completed,
      failed: record.failed,
      inProgress: record.inProgress,
      createdAt: record.createdAt,
      unusable,
      handEdited,
      ...this.pendingRestart.has(id)
        ? {
            pendingRestart:
              '他的配置已保存，但旧的组装还挂着——他当时正在任务中，或有会话开在他身上。'
              + '重启进程后生效；含 MCP 的改动在那之前派单会失败。',
          }
        : {},
    }
  }

  private async requireProfile(id: AdventurerId): Promise<AdventurerProfile> {
    const profile = await this.read(id)
    if (profile === undefined) throw new Error(`rpgRoster: adventurer "${id}" vanished mid-write`)
    return profile
  }
}

export * from './assembly.ts'
export * from './errors.ts'
export * from './types.ts'
export default RosterService
