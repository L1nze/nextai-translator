/** """为语言识别、翻译和结果展示提供同一个取消信号。""" */
import { useCallback, useEffect, useRef, useState } from 'react'
import { detectLang, intoLangCode, type LangCode } from '../lang'
import { runTranslation, type TranslationInput, type TranslationResult } from '../services/translation'
import type { ISettings } from '../types'

export type Request = Pick<TranslationInput, 'text' | 'action' | 'selectedWord' | 'retry'> & {
    from?: LangCode
    to?: LangCode
}

export interface View extends TranslationResult {
    input: Request
    source: LangCode
    target: LangCode
}

type Output = {
    view?: View
    pending: boolean
    error?: string
    stopped?: boolean
    complete?: boolean
}

/** Resolve automatic direction without overriding a manual target. */
export function targetFor(source: LangCode, request: Request, fallback: string) {
    if (request.action.mode === 'polishing') return source
    if (request.to) return request.to
    const chinese = source === 'zh-Hans' || source === 'zh-Hant'
    return chinese && request.action.mode === 'translate' ? 'en' : intoLangCode(fallback)
}

/** Ignore stale detection, progress and terminal events. */
async function execute(input: Request, settings: ISettings, signal: AbortSignal, update: (state: Output) => void) {
    const source = input.from ?? (await detectLang(input.text))
    if (signal.aborted) return
    const target = targetFor(source, input, settings.defaultTargetLanguage)
    const view = { input, source, target }
    const onProgress = (data: TranslationResult) => {
        if (!signal.aborted) update({ pending: true, view: { ...view, ...data } })
    }
    onProgress({ text: '', wordMode: false })
    const result = await runTranslation({
        text: input.text,
        action: input.action,
        selectedWord: input.selectedWord,
        retry: input.retry,
        sourceLang: source,
        targetLang: target,
        signal,
        settings,
        onProgress,
    })
    if (!signal.aborted) update({ pending: false, complete: true, view: { ...view, ...result } })
}

/** Own one live request and allow offline restoration. */
export function useTranslationTask(settings: ISettings) {
    const active = useRef<AbortController>()
    const [output, update] = useState<Output>({ pending: false })
    useEffect(() => () => active.current?.abort(), [])
    const restore = useCallback((view?: View) => {
        active.current?.abort()
        update({ pending: false, view })
    }, [])
    const stop = useCallback(() => {
        active.current?.abort()
        update((state) => ({ ...state, pending: false, stopped: true, complete: false }))
    }, [])
    const start = useCallback(
        (input: Request) => {
            if (!input.text.trim()) return restore()
            active.current?.abort()
            const controller = new AbortController()
            active.current = controller
            update({ pending: true })
            void execute(input, settings, controller.signal, update).catch((error) => {
                if (controller.signal.aborted) return
                update({ pending: false, error: error instanceof Error ? error.message : String(error) })
            })
        },
        [settings, restore]
    )
    return { output, start, stop, restore }
}
