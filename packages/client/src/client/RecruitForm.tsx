/**
 * The recruit / reconfigure form: a stone charter panel in the guild's own
 * chrome, raised over whatever page opened it.
 *
 * One form serves both, because the roster takes a COMPLETE profile either
 * way: reconfiguring restates everything and the generated composition is
 * rewritten wholesale. A partial-edit form would imply a merge the roster
 * deliberately does not perform.
 *
 * It used to render inside dsh's shipped Modal; it now draws its own overlay
 * for the same reason the pages do — the charter is a guild surface, and the
 * app's neutral dialog around guild content read as a settings sheet with a
 * costume on. The overlay opts back into pointer events itself because the
 * `shell.overlay` layer is click-through by default.
 *
 * The two halves of the line dsh draws are marked on every section: name and
 * description are display text that physically cannot reach the model; the
 * persona becomes his system-prompt section. The reaches-the-model mark is
 * drawn as a tilted red chop — it is the one line the whole game-layer
 * discipline hangs on, and it should read as officialdom, not as a caption.
 *
 * @module dsh-rpg-client/client/RecruitForm
 */

import { useState, type CSSProperties, type ReactElement, type ReactNode } from 'react'
import { call, type Adventurer, type McpInput, type SkillInput } from './api.ts'
import { act, closeForm, useHall, type FormMode } from './store.ts'
import { BRUSH, TITLE } from './theme.ts'
import { Act } from './GuildPages.tsx'
import { C, Corners, Cta, FIELD_WELL, frame, Lozenge, RpgFx, Scrollwork, Seal } from './rpg.tsx'

/** One writing well on the charter's stone. */
const well: CSSProperties = {
  ...FIELD_WELL,
  width: '100%', padding: '7px 10px', fontSize: 12.5, boxSizing: 'border-box',
}

const textarea: CSSProperties = {
  ...well,
  resize: 'vertical', lineHeight: 1.65,
}

/** A labelled group, with the note that explains what the group does. */
function Field(
  { label, note, children }: { label: string; note?: string; children: ReactNode },
): ReactElement {
  return (
    <div style={{ marginBottom: 12 }}>
      <div style={{
        fontSize: 11.5, fontFamily: BRUSH, letterSpacing: 1.5,
        color: C.inkSoft, marginBottom: 5,
      }}>
        {label}
      </div>
      {children}
      {note === undefined ? null
        : <div style={{ fontSize: 10.5, color: C.inkFaint, marginTop: 4, lineHeight: 1.6 }}>{note}</div>}
    </div>
  )
}

/**
 * Whether a section's contents reach the model. The positive mark is a tilted
 * red chop (ink, officialdom); the negative one is a quiet caption. They must
 * not look symmetric — one of them is a warning.
 */
function ReachMark({ reaches }: { reaches: boolean }): ReactElement {
  return reaches
    ? (
        <span style={{
          fontSize: 9.5, letterSpacing: 1.5, padding: '2px 7px', flex: 'none',
          fontFamily: BRUSH,
          color: 'var(--dsw-alias-state-error-primary)',
          border: '1px solid var(--dsw-alias-state-error-secondary)',
          boxShadow: 'inset 0 0 0 2px rgba(163,51,39,.16)',
          borderRadius: 3,
          transform: 'rotate(-2deg)',
        }}>
          进入模型上下文
        </span>
      )
    : (
        <span style={{
          fontSize: 9.5, letterSpacing: 1.5, padding: '2px 7px', flex: 'none',
          color: C.inkFaint, border: `1px solid ${C.rule}`, borderRadius: 3, opacity: .85,
        }}>
          仅界面展示
        </span>
      )
}

/** A section banner: gilt label, rule running out, then the reach mark. */
function Band({ title, reaches }: { title: string; reaches: boolean }): ReactElement {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 9, margin: '20px 0 12px' }}>
      <Lozenge size={6} />
      <span style={{
        fontFamily: BRUSH, fontSize: 12.5, letterSpacing: 3, color: C.gold, whiteSpace: 'nowrap',
      }}>
        {title}
      </span>
      <span style={{ flex: 1, height: 1, background: `linear-gradient(90deg, ${C.goldDim}, transparent)` }} />
      <ReachMark reaches={reaches} />
    </div>
  )
}

/** Build the form's initial values from an existing adventurer, or blank. */
function initialFor(mode: FormMode, roster: readonly Adventurer[]): {
  name: string
  description: string
  provider: string
  model: string
} {
  if (mode.kind === 'recruit') return { name: '', description: '', provider: '', model: '' }
  const who = roster.find(entry => entry.id === mode.id)
  return {
    name: who?.name ?? mode.id,
    description: who?.description ?? '',
    provider: who?.model.provider ?? '',
    model: who?.model.model ?? '',
  }
}

export function RecruitForm(): ReactElement | null {
  const { form, providers, board, busy } = useHall()
  const roster = board?.adventurers ?? []
  const seed = form === undefined ? undefined : initialFor(form, roster)

  const [id, setId] = useState('')
  const [name, setName] = useState(seed?.name ?? '')
  const [description, setDescription] = useState(seed?.description ?? '')
  const [persona, setPersona] = useState('')
  const [provider, setProvider] = useState(seed?.provider ?? '')
  const [model, setModel] = useState(seed?.model ?? '')
  const [skills, setSkills] = useState<SkillInput[]>([])
  const [mcp, setMcp] = useState<McpInput[]>([])

  if (form === undefined) return null

  const editing = form.kind === 'edit'
  const models = providers.find(entry => entry.id === provider)?.models ?? []
  const complete = (editing || id !== '') && name !== '' && persona !== ''
    && provider !== '' && model !== ''

  const submit = async (): Promise<void> => {
    const profile = {
      name,
      ...description === '' ? {} : { description },
      persona,
      model: { provider, model },
      ...skills.length === 0 ? {} : { skills },
      ...mcp.length === 0 ? {} : { mcpServers: mcp },
    }
    const ok = await act(() => call(
      editing ? 'adventurer.reconfigure' : 'adventurer.recruit',
      { id: editing ? form.id : id, profile },
    ))
    if (ok) closeForm()
  }

  return (
    <div
      onClick={closeForm}
      style={{
        position: 'fixed', inset: 0, zIndex: 10,
        // The overlay layer is click-through; this backdrop opts back in.
        pointerEvents: 'auto',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        background: 'var(--dsw-alias-bg-mask-1)',
        animation: 'rpg-rise .18s ease-out backwards',
      }}
    >
      <RpgFx />
      <div
        onClick={e => e.stopPropagation()}
        style={{
          position: 'relative',
          width: 'min(640px, 94vw)', maxHeight: '88vh',
          display: 'flex', flexDirection: 'column',
          background: `linear-gradient(180deg, ${C.panel}, ${C.panelDeep})`,
          color: C.ink, fontFamily: BRUSH, fontSize: 12,
          ...frame({ weight: 'heavy' }),
        }}
      >
        <Corners />

        <div style={{
          flex: 'none', display: 'flex', alignItems: 'center', gap: 11,
          padding: '16px 20px 0',
        }}>
          <Seal size={24} glyph={editing ? '改' : '募'} />
          <span style={{
            fontFamily: TITLE, fontSize: 19, letterSpacing: 4,
            color: C.gold, textShadow: '0 1px 2px rgba(0,0,0,.5)',
          }}>
            {editing ? `调整 · ${form.id}` : '招募冒险家'}
          </span>
          <span style={{ flex: 1 }} />
          <button
            type="button"
            aria-label="取消"
            onClick={closeForm}
            style={{
              width: 26, height: 26, padding: 0, lineHeight: 1,
              color: C.inkFaint, background: 'transparent',
              border: `1px solid ${C.rule}`, borderRadius: 2, cursor: 'pointer',
            }}
          >
            ✕
          </button>
        </div>
        <div style={{ flex: 'none', padding: '10px 20px 2px' }}><Scrollwork /></div>

        <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: '0 20px 14px' }}>
          <Band title="身份" reaches={false} />
          {editing ? null : (
            <Field label="id" note="会成为他的 preset 目录名，只能用小写字母、数字和连字符，之后不可更改。">
              <input
                className="rpg-stone-well"
                value={id}
                onChange={e => setId(e.target.value)}
                placeholder="blacksmith"
                style={well}
              />
            </Field>
          )}
          <Field label="名称">
            <input
              className="rpg-stone-well"
              value={name}
              onChange={e => setName(e.target.value)}
              placeholder="铁匠老张"
              style={well}
            />
          </Field>
          <Field label="描述" note="名称与描述写进 preset.yml，物理上到不了模型。">
            <input
              className="rpg-stone-well"
              value={description}
              onChange={e => setDescription(e.target.value)}
              style={well}
            />
          </Field>

          <Band title="人设" reaches />
          <Field
            label="人设指令"
            note={editing
              ? '成为他的系统提示词段落。表单陈述的是完整配置，这里留空会清掉他原有的人设。'
              : '成为他的系统提示词段落。'}
          >
            <textarea
              className="rpg-stone-well"
              value={persona}
              onChange={e => setPersona(e.target.value)}
              rows={4}
              style={textarea}
              placeholder="You are a systems engineer who…"
            />
          </Field>

          <Band title="模型" reaches />
          <Field label="provider 与模型" note="必填，不继承全局默认——背后跑哪个模型属于他的身份。">
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <select
                className="rpg-stone-well"
                value={provider}
                onChange={e => { setProvider(e.target.value); setModel('') }}
                style={{ ...well, width: undefined, flex: '1 1 180px', minWidth: 0 }}
              >
                <option value="">选择 provider…</option>
                {providers.map(entry => <option key={entry.id} value={entry.id}>{entry.name}</option>)}
              </select>
              <select
                className="rpg-stone-well"
                value={model}
                onChange={e => setModel(e.target.value)}
                style={{ ...well, width: undefined, flex: '1 1 180px', minWidth: 0 }}
              >
                <option value="">选择模型…</option>
                {models.map(entry => <option key={entry.id} value={entry.id}>{entry.name}</option>)}
              </select>
            </div>
          </Field>

          <Band title="skill" reaches />
          {skills.map((skill, index) => (
            <div key={index} style={{ display: 'grid', gap: 6, marginBottom: 10 }}>
              <div style={{ display: 'flex', gap: 8 }}>
                <input
                  className="rpg-stone-well"
                  value={skill.name}
                  placeholder="skill 目录名"
                  onChange={e => setSkills(skills.map((s, i) => i === index ? { ...s, name: e.target.value } : s))}
                  style={{ ...well, width: undefined, flex: 1 }}
                />
                <Act onClick={() => setSkills(skills.filter((_, i) => i !== index))}>移除</Act>
              </div>
              <textarea
                className="rpg-stone-well"
                value={skill.content}
                placeholder={'---\nname: …\ndescription: …\n---\n\n正文'}
                rows={3}
                onChange={e => setSkills(skills.map((s, i) => i === index ? { ...s, content: e.target.value } : s))}
                style={textarea}
              />
            </div>
          ))}
          <Act onClick={() => setSkills([...skills, { name: '', content: '' }])}>+ 添加 skill</Act>

          <Band title="MCP 服务器" reaches />
          {mcp.map((server, index) => (
            <div key={index} style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
              <input
                className="rpg-stone-well"
                value={server.serverName}
                placeholder="名称"
                onChange={e => setMcp(mcp.map((s, i) => i === index ? { ...s, serverName: e.target.value } : s))}
                style={{ ...well, width: 120 }}
              />
              <input
                className="rpg-stone-well"
                value={server.command}
                placeholder="命令"
                onChange={e => setMcp(mcp.map((s, i) => i === index ? { ...s, command: e.target.value } : s))}
                style={{ ...well, width: undefined, flex: 1 }}
              />
              <input
                className="rpg-stone-well"
                value={(server.args ?? []).join(' ')}
                placeholder="参数"
                onChange={e => setMcp(mcp.map((s, i) => i === index
                  ? { ...s, args: e.target.value === '' ? [] : e.target.value.split(/\s+/) }
                  : s))}
                style={{ ...well, width: undefined, flex: 1 }}
              />
              <Act onClick={() => setMcp(mcp.filter((_, i) => i !== index))}>移除</Act>
            </div>
          ))}
          <Act onClick={() => setMcp([...mcp, { transport: 'stdio', serverName: '', command: '' }])}>
            + 添加 MCP 服务器
          </Act>
          <div style={{ fontSize: 10.5, color: C.inkFaint, marginTop: 8, lineHeight: 1.6 }}>
            保存后会回收他的旧组装，因此无需重启——除非他此刻正在任务中，那种情况名册上会写明。
          </div>
        </div>

        {/* The decision sits in a footer well, like the detail panel's acts. */}
        <div style={{
          flex: 'none', display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 10,
          padding: '12px 18px', borderTop: `1px solid ${C.rule}`,
          background: C.panelDeep,
        }}>
          <Act onClick={closeForm}>取消</Act>
          <div style={{ width: 168 }}>
            <Cta disabled={!complete || busy} onClick={() => void submit()}>
              {editing ? '保 存' : '招 募'}
            </Cta>
          </div>
        </div>
      </div>
    </div>
  )
}
