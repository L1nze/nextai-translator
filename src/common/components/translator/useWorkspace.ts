/** """同步编辑草稿、翻译动作与语言选择，区分输入、提交和历史回填。""" */
import { useCallback, useEffect, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useTranslation } from 'react-i18next'
import { listen } from '@tauri-apps/api/event'
import toast from 'react-hot-toast/headless'
import { actionService } from '../../services/action'
import type { Action } from '../../services/db'
import { useTranslationTask, type View } from '../../hooks/useTranslationTask'
import { intoLangCode, type LangCode } from '../../lang'
import type { ISettings } from '../../types'
import { isTauri } from '../../utils'
import { useNavigation } from './useNavigation'
import { useInlineResult } from './useDesktop'

export interface Selection {
    text: string
}
interface Choice {
    from?: LangCode
    to?: LangCode
    actionId?: number
}
interface Draft extends Choice {
    text: string
    selectedWord: string
    highlights: string[]
}
const blank: Draft = { text: '', selectedWord: '', highlights: [] }
const emptyActions: Action[] = []

/** Resolve persisted action ids, including legacy mode names. */
function useActions(defaultMode: string, id?: number) {
    const [revision, refresh] = useState(0)
    const actions = useLiveQuery(() => actionService.list(), [revision]) ?? emptyActions
    useEffect(() => {
        if (!isTauri()) return
        const stop = listen('refresh-actions', () => refresh((n) => n + 1))
        return () => {
            void stop.then((dispose) => dispose())
        }
    }, [])
    const active =
        actions.find((a) => a.id === id) ??
        actions.find((a) => a.mode === defaultMode || a.id === Number(defaultMode)) ??
        actions.find((a) => a.mode === 'translate') ??
        actions[0]
    return { actions, active }
}

/** Launch requests with a snapshot of the current draft. */
function useDraft(settings: ISettings) {
    const [draft, setDraft] = useState<Draft>(blank)
    const { actions, active } = useActions(settings.defaultTranslateMode, draft.actionId)
    const task = useTranslationTask(settings)
    const { t } = useTranslation()
    const run = (next: Draft, action = active, retry = false) => {
        setDraft(next)
        if (!next.text.trim()) return task.restore()
        if (!action) return void toast(t('No available action'))
        task.start({ text: next.text, selectedWord: next.selectedWord, from: next.from, to: next.to, action, retry })
    }
    const reset = task.restore
    const restore = useCallback(
        (view: View) => {
            setDraft({
                ...blank,
                text: view.input.text,
                selectedWord: view.input.selectedWord,
                actionId: view.input.action.id,
                from: view.input.from,
                to: view.input.to,
            })
            reset(view)
        },
        [reset]
    )
    const { output } = task
    const navigation = useNavigation(output.complete ? output.view : undefined, restore, actions)
    useInlineResult(output.view?.text ?? '', output.pending, output.error)
    return { draft, setDraft, actions, active, run, output, navigation, stop: task.stop, reset: task.restore }
}

/** Calculate language labels without persisting detected languages. */
function labels(state: ReturnType<typeof useDraft>, fallback: string) {
    const { draft, output, active } = state
    const view = output.view
    const source = draft.from ?? (view?.input.text === draft.text ? view.source : undefined)
    const destination = draft.to ?? view?.target ?? intoLangCode(fallback)
    const target = active?.mode === 'polishing' ? source ?? destination : destination
    return { source, target }
}

/** Keep explicit choices when new text arrives from the desktop. */
function useExternal(selection: Selection | undefined, state: ReturnType<typeof useDraft>, auto: boolean) {
    const seen = useRef<Selection>()
    const current = useRef(state)
    current.current = state
    const ready = !!state.active
    useEffect(() => {
        if (!ready || !selection || seen.current === selection) return
        seen.current = selection
        const { draft, run, setDraft } = current.current
        const next = { ...draft, text: selection.text, selectedWord: '', highlights: [] }
        if (auto) run(next)
        else {
            current.current.reset()
            setDraft(next)
        }
    }, [selection, ready, auto])
}

/** Coordinate user actions and independent editing state. */
export function useWorkspace(settings: ISettings, selection?: Selection) {
    const state = useDraft(settings)
    const { draft, setDraft, run, active, reset, output } = state
    const { source, target } = labels(state, settings.defaultTargetLanguage)
    useExternal(selection, state, settings.defaultTranslateMode !== 'nop')
    const edit = (text: string) => {
        setDraft((prev) => ({ ...prev, text, selectedWord: '', highlights: [] }))
        if (!text || output.pending || output.error || output.stopped) reset()
    }
    const change = (choice: Choice, action = active) => run({ ...draft, ...choice, selectedWord: '' }, action)
    const swap = () => {
        const text = output.view?.input.text === draft.text && output.complete ? output.view.text : draft.text
        run({ ...draft, from: target, to: source ?? 'en', text, selectedWord: '', highlights: [] })
    }
    const selectWord = (selectedWord: string) => {
        if (selectedWord === draft.selectedWord || active?.mode !== 'translate') return
        const next = { ...draft, selectedWord, highlights: [] }
        if (output.view?.input.text === draft.text) run(next)
        else setDraft(next)
    }
    return { ...state, source, target, edit, change, swap, selectWord }
}

export type Workspace = ReturnType<typeof useWorkspace>
