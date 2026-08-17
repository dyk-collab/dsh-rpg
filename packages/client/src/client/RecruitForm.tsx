/**
 * The recruit / reconfigure form, in dsh's own Modal.
 *
 * One form serves both, because the roster takes a COMPLETE profile either
 * way: reconfiguring restates everything and the generated composition is
 * rewritten wholesale. A partial-edit form would imply a merge the roster
 * deliberately does not perform.
 *
 * The two halves of the line dsh draws are labelled on screen. Name and
 * description are display text that physically cannot reach the model; the
 * persona becomes his system-prompt section. Confusing the two is the easiest
 * way to leak the game layer into an adventurer's head.
 *
 * @module dsh-rpg-client/client/RecruitForm
 */

import { useState, type ReactElement, type ReactNode } from 'react'
import { Button, Input, Modal } from '@deepseek-ai/dsh-client-ui-primitives'
import { call, type Adventurer, type McpInput, type SkillInput } from './api.ts'
import { act, closeForm, useHall, type FormMode } from './store.ts'
import { T } from './tokens.ts'
import { BRUSH } from './theme.ts'
import { C, FIELD_WELL, Lozenge } from './rpg.tsx'

const textarea = {
  ...FIELD_WELL,
  width: '100%',
  padding: '6px 9px',
  fontSize: 12,
  resize: 'vertical' as const,
  boxSizing: 'border-box' as const,
}

const select = {
  ...FIELD_WELL,
  padding: '5px 8px',
  fontSize: 12,
}

/** A labelled group, with the note that explains what the group does. */
function Field(
  { label, note, children }: { label: string; note?: string; children: ReactNode },
): ReactElement {
  return (
    <div style={{ marginBottom: 10 }}>
      <div style={{ fontSize: 11, color: T.labelSecondary, marginBottom: 4 }}>{label}</div>
      {children}
      {note === undefined ? null
        : <div style={{ fontSize: 10, color: T.labelTertiary, marginTop: 4, lineHeight: 1.5 }}>{note}</div>}
    </div>
  )
}

/** A section banner carrying whether its contents reach the model. The
 * reaches-the-model mark is styled as an inked stamp — it is the one line the
 * whole game-layer discipline hangs on, so it should read as officialdom, not
 * as a caption. */
function Band({ title, reaches }: { title: string; reaches: boolean }): ReactElement {
  return (
    <div style={{
      display: 'flex', alignItems: 'center', gap: 8,
      margin: '18px 0 10px',
      paddingBottom: 6,
      borderBottom: `1px solid ${T.border}`,
    }}>
      <Lozenge size={6} tone={C.gold} />
      <span style={{
        fontFamily: BRUSH, fontSize: 12.5, letterSpacing: 3, color: C.gold,
      }}>
        {title}
      </span>
      <span style={{
        fontSize: 9.5, letterSpacing: 1, padding: '1px 6px', borderRadius: 2,
        color: reaches ? T.warn : T.labelTertiary,
        border: `1px solid ${reaches ? T.warn : T.border}`,
        opacity: reaches ? 1 : .8,
      }}>
        {reaches ? '进入模型上下文' : '仅界面展示'}
      </span>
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
    <Modal
      open
      onClose={closeForm}
      title={editing ? `调整 ${form.id}` : '招募冒险家'}
      closeLabel="取消"
      footer={
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
          <Button size="sm" variant="ghost" onClick={closeForm}>取消</Button>
          <Button size="sm" variant="primary" disabled={!complete || busy} onClick={() => void submit()}>
            {editing ? '保存' : '招募'}
          </Button>
        </div>
      }
    >
      {/* `width` rather than `minWidth`: the modal sizes itself, and a min
          wider than it renders pushed the model picker past its right edge. */}
      <div style={{ fontSize: 12, color: T.label, width: 'min(520px, 70vw)', maxWidth: '100%' }}>
        <Band title="身份" reaches={false} />
        {editing ? null : (
          <Field label="id" note="会成为他的 preset 目录名，只能用小写字母、数字和连字符，之后不可更改。">
            <Input value={id} onChange={e => setId(e.target.value)} placeholder="blacksmith" style={{ width: '100%' }} />
          </Field>
        )}
        <Field label="名称">
          <Input value={name} onChange={e => setName(e.target.value)} placeholder="铁匠老张" style={{ width: '100%' }} />
        </Field>
        <Field label="描述" note="名称与描述写进 preset.yml，物理上到不了模型。">
          <Input value={description} onChange={e => setDescription(e.target.value)} style={{ width: '100%' }} />
        </Field>

        <Band title="人设" reaches />
        <Field
          label="人设指令"
          note={editing
            ? '成为他的系统提示词段落。表单陈述的是完整配置，这里留空会清掉他原有的人设。'
            : '成为他的系统提示词段落。'}
        >
          <textarea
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
              value={provider}
              onChange={e => { setProvider(e.target.value); setModel('') }}
              style={{ ...select, flex: '1 1 180px', minWidth: 0 }}
            >
              <option value="">选择 provider…</option>
              {providers.map(entry => <option key={entry.id} value={entry.id}>{entry.name}</option>)}
            </select>
            <select
              value={model}
              onChange={e => setModel(e.target.value)}
              style={{ ...select, flex: '1 1 180px', minWidth: 0 }}
            >
              <option value="">选择模型…</option>
              {models.map(entry => <option key={entry.id} value={entry.id}>{entry.name}</option>)}
            </select>
          </div>
        </Field>

        <Band title="skill" reaches />
        {skills.map((skill, index) => (
          <div key={index} style={{ display: 'grid', gap: 6, marginBottom: 8 }}>
            <div style={{ display: 'flex', gap: 8 }}>
              <Input
                value={skill.name}
                placeholder="skill 目录名"
                onChange={e => setSkills(skills.map((s, i) => i === index ? { ...s, name: e.target.value } : s))}
                style={{ flex: 1 }}
              />
              <Button size="sm" variant="ghost" onClick={() => setSkills(skills.filter((_, i) => i !== index))}>
                移除
              </Button>
            </div>
            <textarea
              value={skill.content}
              placeholder={'---\nname: …\ndescription: …\n---\n\n正文'}
              rows={3}
              onChange={e => setSkills(skills.map((s, i) => i === index ? { ...s, content: e.target.value } : s))}
              style={textarea}
            />
          </div>
        ))}
        <Button size="sm" variant="ghost" onClick={() => setSkills([...skills, { name: '', content: '' }])}>
          + 添加 skill
        </Button>

        <Band title="MCP 服务器" reaches />
        {mcp.map((server, index) => (
          <div key={index} style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
            <Input
              value={server.serverName}
              placeholder="名称"
              onChange={e => setMcp(mcp.map((s, i) => i === index ? { ...s, serverName: e.target.value } : s))}
              style={{ width: 120 }}
            />
            <Input
              value={server.command}
              placeholder="命令"
              onChange={e => setMcp(mcp.map((s, i) => i === index ? { ...s, command: e.target.value } : s))}
              style={{ flex: 1 }}
            />
            <Input
              value={(server.args ?? []).join(' ')}
              placeholder="参数"
              onChange={e => setMcp(mcp.map((s, i) => i === index
                ? { ...s, args: e.target.value === '' ? [] : e.target.value.split(/\s+/) }
                : s))}
              style={{ flex: 1 }}
            />
            <Button size="sm" variant="ghost" onClick={() => setMcp(mcp.filter((_, i) => i !== index))}>
              移除
            </Button>
          </div>
        ))}
        <Button
          size="sm"
          variant="ghost"
          onClick={() => setMcp([...mcp, { transport: 'stdio', serverName: '', command: '' }])}
        >
          + 添加 MCP 服务器
        </Button>
        <div style={{ fontSize: 10, color: T.labelTertiary, marginTop: 6, lineHeight: 1.5 }}>
          保存后会回收他的旧组装，因此无需重启——除非他此刻正在任务中，那种情况名册上会写明。
        </div>
      </div>
    </Modal>
  )
}
