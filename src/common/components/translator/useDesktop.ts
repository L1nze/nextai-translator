/** """管理桌面快捷键、译文回填和行内窗口的流式同步。""" */
import { useCallback, useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import toast from 'react-hot-toast/headless'
import { emitTo, listen } from '@tauri-apps/api/event'
import { commands } from '@/tauri/bindings'
import { isMacOS, isTauri } from '../../utils'

/** Throttle in-progress events but always send the final state. */
export function useInlineResult(text: string, pending: boolean, error?: string) {
    const last = useRef(0)
    useEffect(() => {
        if (!isTauri() || (!text && !pending && !error)) return
        const now = Date.now()
        if (pending && now - last.current < 400) return
        last.current = now
        void emitTo('inline_lookup', 'translated-text-chunk', { text: error || text, done: !pending }).catch(
            () => undefined
        )
    }, [pending, text, error])
}

/** Check the native result before confirming insertion. */
export function useInsertion(text: string) {
    const { t } = useTranslation()
    const insert = useCallback(async () => {
        if (!text || !isTauri()) return
        try {
            const result = await commands.insertTranslationIntoPreviousInput(text)
            if (result.status === 'error') throw new Error(result.error)
            toast(t('Inserted into previous input'))
        } catch {
            toast(t('Failed to insert into previous input'))
        }
    }, [text, t])
    useEffect(() => {
        if (!text) return
        const onKey = (event: KeyboardEvent) => {
            if (event.key !== 'Enter' || !event.shiftKey || !(isMacOS ? event.metaKey : event.ctrlKey)) return
            event.preventDefault()
            void insert()
        }
        document.addEventListener('keydown', onKey)
        return () => document.removeEventListener('keydown', onKey)
    }, [insert, text])
    return insert
}

/** Focus the textarea on a native window activation. */
export function useFocus(editor: React.RefObject<HTMLTextAreaElement>, hidden: boolean) {
    useEffect(() => {
        if (hidden) return
        const focus = () => editor.current?.focus({ preventScroll: true })
        focus()
        if (!isTauri()) return
        const stop = listen('tauri://focus', focus)
        return () => {
            void stop.then((dispose) => dispose())
        }
    }, [editor, hidden])
}
