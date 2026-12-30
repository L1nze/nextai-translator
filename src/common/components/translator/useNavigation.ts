/** """保留最近五十次成功结果，前进、后退和历史回填不发请求。""" */
import { useCallback, useEffect, useRef, useState } from 'react'
import { listen } from '@tauri-apps/api/event'
import type { Action, HistoryItem } from '../../services/db'
import type { View } from '../../hooks/useTranslationTask'
import { isTauri } from '../../utils'

/** Identify a view without comparing translated paragraphs. */
function samePage(a: View | undefined, b: View) {
    return (
        a?.input.text === b.input.text &&
        a.input.action.id === b.input.action.id &&
        a.source === b.source &&
        a.target === b.target &&
        a.input.selectedWord === b.input.selectedWord
    )
}

/** Bind history keys and mouse buttons once. */
function useNavigationKeys(move: (delta: number) => void) {
    useEffect(() => {
        const key = (event: KeyboardEvent) => {
            if (!(event.metaKey || event.ctrlKey) || event.shiftKey || event.altKey) return
            if (event.key !== '[' && event.key !== ']') return
            event.preventDefault()
            move(event.key === '[' ? -1 : 1)
        }
        const mouse = (event: MouseEvent) => {
            if (event.button !== 3 && event.button !== 4) return
            event.preventDefault()
            move(event.button === 3 ? -1 : 1)
        }
        document.addEventListener('keydown', key)
        document.addEventListener('mouseup', mouse)
        return () => {
            document.removeEventListener('keydown', key)
            document.removeEventListener('mouseup', mouse)
        }
    }, [move])
}

/** Restore an existing entry even if its action was deleted. */
export function historyView(item: HistoryItem, actions: Action[]): View {
    const action = actions.find((a) => a.id === item.actionId) ??
        actions.find((a) => a.mode && a.mode === item.actionMode) ??
        actions[0] ?? { idx: 0, mode: 'translate', name: 'Translate', updatedAt: '', createdAt: '' }
    return {
        input: { text: item.text, action, selectedWord: '' },
        text: item.translatedText,
        source: item.sourceLang,
        target: item.targetLang,
        wordMode: !!item.wordMode,
    }
}

/** Store only successful translations and restored history. */
export function useNavigation(done: View | undefined, restore: (view: View) => void, actions: Action[]) {
    const stack = useRef<View[]>([])
    const [index, setIndex] = useState(-1)
    const remember = useCallback(
        (view: View) => {
            if (samePage(stack.current[index], view)) {
                stack.current[index] = view
                return
            }
            stack.current.splice(index + 1, Infinity, view)
            if (stack.current.length > 50) stack.current.shift()
            setIndex(stack.current.length - 1)
        },
        [index]
    )
    useEffect(() => {
        if (done) remember(done)
    }, [done, remember])
    const move = useCallback(
        (delta: number) => {
            const view = stack.current[index + delta]
            if (!view) return
            setIndex(index + delta)
            restore(view)
        },
        [index, restore]
    )
    useNavigationKeys(move)
    const open = useCallback(
        (item: HistoryItem) => {
            const page = historyView(item, actions)
            remember(page)
            restore(page)
        },
        [actions, restore, remember]
    )
    useHistoryListener(open)
    return { open, move, back: index > 0, forward: index + 1 < stack.current.length }
}

/** Consume history events without re-registering on each render. */
function useHistoryListener(open: (item: HistoryItem) => void) {
    const callback = useRef(open)
    callback.current = open
    useEffect(() => {
        if (!isTauri()) return
        const stop = listen<HistoryItem>('history:restore', ({ payload }) => callback.current(payload))
        return () => {
            void stop.then((dispose) => dispose())
        }
    }, [])
}
