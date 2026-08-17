/**
 * Whether the guild hall is open, plus the board it is showing.
 *
 * Module-level because two separate slot registrations — the sidebar button
 * and the overlay panel — must agree on it, and they have no common React
 * ancestor to hold it. Both live in this one bundle, so a module singleton is
 * the narrowest thing that can join them.
 *
 * @module dsh-rpg-client/client/store
 */

import { useSyncExternalStore } from 'react'
import { readBoard, readModels, type Board, type ProviderInfo } from './api.ts'

/** Which adventurer the form is editing, or that it is creating a new one. */
export type FormMode = { kind: 'recruit' } | { kind: 'edit'; id: string }

/**
 * Which guild page fills the main area.
 *
 * `undefined` means none — the app's own conversation surface shows through,
 * which is what makes the sidebar a real navigation column rather than a set
 * of panels: picking a session simply clears this.
 */
export type View = 'board' | 'roster' | undefined

/** What the hall is currently showing. */
export interface HallState {
  readonly open: boolean
  readonly board: Board | undefined
  /** Provider catalogue, read once per opening of the form. */
  readonly providers: readonly ProviderInfo[]
  /** The recruit/reconfigure form, when open. */
  readonly form: FormMode | undefined
  /** Which guild page fills the main area; undefined leaves the conversation visible. */
  readonly view: View
  /** Live width of the navigation column, so a page can start where it ends. */
  readonly railWidth: number
  /** Set while a read or an action is in flight. */
  readonly busy: boolean
  /** The last refusal, shown verbatim until the next successful action. */
  readonly error: string | undefined
}

let state: HallState = {
  open: false,
  board: undefined,
  providers: [],
  form: undefined,
  view: 'board',
  railWidth: 280,
  busy: false,
  error: undefined,
}
const listeners = new Set<() => void>()

function set(next: Partial<HallState>): void {
  state = { ...state, ...next }
  for (const listener of listeners) listener()
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** Subscribe a component to the hall's state. */
export function useHall(): HallState {
  return useSyncExternalStore(subscribe, () => state)
}

/** Re-read the board, replacing whatever is shown. */
export async function refresh(): Promise<void> {
  set({ busy: true })
  try {
    set({ board: await readBoard(), error: undefined })
  } catch (error: unknown) {
    set({ error: error instanceof Error ? error.message : String(error) })
  } finally {
    set({ busy: false })
  }
}

/**
 * Show one guild page, or clear back to the conversation.
 * @param view - the page to show; `undefined` reveals the app's own surface.
 */
export function show(view: View): void {
  set({ view, form: undefined })
  if (view !== undefined) void refresh()
}

/** Record the navigation column's rendered width so pages can align to it. */
export function setRailWidth(railWidth: number): void {
  if (state.railWidth !== railWidth) set({ railWidth })
}

/**
 * Open the recruit/reconfigure form.
 *
 * The provider catalogue is read here rather than with the board: it changes
 * only when adapters do, and the board is re-read after every action.
 * @param mode - whether the form creates somebody or edits an existing one.
 */
export async function openForm(mode: FormMode): Promise<void> {
  set({ form: mode, error: undefined })
  if (state.providers.length > 0) return
  try {
    set({ providers: (await readModels()).providers })
  } catch (error: unknown) {
    set({ error: error instanceof Error ? error.message : String(error) })
  }
}

/** Close the form without saving. */
export function closeForm(): void {
  set({ form: undefined })
}

/**
 * Run one board-changing action and re-read afterwards.
 *
 * The re-read is unconditional: an action changes rows this panel does not
 * track individually (a settlement moves gold, a dispatch moves status), and
 * patching them locally would be a second source of truth for the board.
 * @param action - the call to make.
 * @returns whether it succeeded, so a form can close only on success.
 */
export async function act(action: () => Promise<unknown>): Promise<boolean> {
  set({ busy: true, error: undefined })
  try {
    await action()
    set({ board: await readBoard() })
    return true
  } catch (error: unknown) {
    set({ error: error instanceof Error ? error.message : String(error) })
    return false
  } finally {
    set({ busy: false })
  }
}
