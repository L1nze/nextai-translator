/** """管理快速翻译的上下文提取、候选切换与请求取消。""" */
import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useSettings } from '../hooks/useSettings'
import { getEngine, FREE_MT_PROVIDERS } from '../engines'
import { quickCandidates } from '../services/quickCandidates'
import { isWindows } from '../utils'
import { translate } from '../translate'
import { detectLang, LangCode } from '../lang'
import { actionService } from '../services/action'
import { historyService } from '../services/history'

import { buildPickerPrompts, parseCandidates, summarizeHistory } from './quickPrompts'
import type { AxContext, Candidate, QuickTranslatorProps } from './QuickTranslator'

/** Coordinate candidate selection and translation. */
export function useQuickTranslation({ fetchContext, onHide }: QuickTranslatorProps) {
    const { t } = useTranslation()
    const { settings } = useSettings()
    const [ctx, setCtx] = useState<AxContext | null>(null)
    const [candidates, setCandidates] = useState<Candidate[]>([])
    const [activeIndex, setActiveIndex] = useState(0)
    const [pickerLoading, setPickerLoading] = useState(false)
    const [pickerError, setPickerError] = useState('')
    const [translation, setTranslation] = useState('')
    const [translating, setTranslating] = useState(false)
    const [translateError, setTranslateError] = useState('')
    const [wideUsed, setWideUsed] = useState(false)

    const pickerAbortRef = useRef<AbortController | null>(null)
    const translateAbortRef = useRef<AbortController | null>(null)

    const targetLang = settings.defaultTargetLanguage || 'en'

    const runPicker = useCallback(
        async (wide: boolean) => {
            pickerAbortRef.current?.abort()
            translateAbortRef.current?.abort()
            const controller = new AbortController()
            pickerAbortRef.current = controller

            setPickerLoading(true)
            setPickerError('')
            setCandidates([])
            setTranslation('')
            setTranslating(false)
            setTranslateError('')
            setActiveIndex(0)

            try {
                const context = await fetchContext(wide)
                if (controller.signal.aborted) return
                setCtx(context)
                const hasContext =
                    context.focusedText.trim() ||
                    context.hoveredText.trim() ||
                    context.selectedText.trim() ||
                    context.paragraphs.length
                if (!hasContext) {
                    setPickerLoading(false)
                    setPickerError(t('Unable to read text from the foreground app.'))
                    return
                }
                if (isWindows || context.selectedText.trim() || FREE_MT_PROVIDERS.has(settings.provider)) {
                    const local = quickCandidates(context, wide)
                    setCandidates(local)
                    setPickerLoading(false)
                    if (local[0]) runTranslateRef.current?.(local[0])
                    return
                }
                const history = await historyService.list({ limit: 200 })
                if (controller.signal.aborted) return
                const historyHint = summarizeHistory(history.map((h) => ({ text: h.text, createdAt: h.createdAt })))
                const { rolePrompt, commandPrompt } = buildPickerPrompts(context, historyHint, targetLang)
                const engine = getEngine(settings.provider)
                let buffer = ''
                let parsed: Candidate[] = []
                let triggeredTranslate = false
                await engine.sendMessage({
                    rolePrompt,
                    commandPrompt,
                    signal: controller.signal,
                    onMessage: async (msg) => {
                        if (controller.signal.aborted) return
                        if (msg.isFullText) {
                            buffer = msg.content
                        } else {
                            buffer += msg.content
                        }
                        const next = parseCandidates(buffer)
                        if (next.length !== parsed.length) {
                            parsed = next
                            setCandidates(next)
                            if (!triggeredTranslate && next.length > 0) {
                                triggeredTranslate = true
                                runTranslateRef.current?.(next[0])
                            }
                        }
                    },
                    onError: (err) => {
                        if (controller.signal.aborted) return
                        setPickerError(err)
                        setPickerLoading(false)
                    },
                    onFinished: () => {
                        if (controller.signal.aborted) return
                        setPickerLoading(false)
                        const finalCandidates = parseCandidates(buffer)
                        if (finalCandidates.length === 0) {
                            setPickerError(t('Could not extract candidates from the screen text.'))
                        }
                    },
                })
            } catch (err) {
                if (controller.signal.aborted) return
                setPickerError(err instanceof Error ? err.message : String(err))
                setPickerLoading(false)
            }
        },
        [fetchContext, settings.provider, targetLang, t]
    )

    const runTranslate = useCallback(
        async (candidate: Candidate) => {
            translateAbortRef.current?.abort()
            const controller = new AbortController()
            translateAbortRef.current = controller
            setTranslating(true)
            setTranslateError('')
            setTranslation('')

            try {
                const action = (await actionService.getByMode('translate')) ?? {
                    mode: 'translate' as const,
                    idx: 0,
                    name: 'Translate',
                    updatedAt: '',
                    createdAt: '',
                }
                if (controller.signal.aborted) return
                const sourceLang = await detectLang(candidate.text)
                if (controller.signal.aborted) return
                await translate({
                    text: candidate.text,
                    detectFrom: sourceLang,
                    detectTo:
                        sourceLang === targetLang && sourceLang.startsWith('zh') ? 'en' : (targetLang as LangCode),
                    mode: 'translate',
                    action,
                    signal: controller.signal,
                    onMessage: async (msg) => {
                        if (controller.signal.aborted) return
                        if (!msg.content) return
                        setTranslation((prev) => (msg.isFullText ? msg.content : prev + msg.content))
                    },
                    onError: (err) => {
                        if (controller.signal.aborted) return
                        setTranslateError(err)
                        setTranslating(false)
                    },
                    onFinish: () => {
                        if (controller.signal.aborted) return
                        setTranslating(false)
                    },
                })
            } catch (err) {
                if (controller.signal.aborted) return
                setTranslateError(err instanceof Error ? err.message : String(err))
                setTranslating(false)
            }
        },
        [targetLang]
    )

    const runTranslateRef = useRef(runTranslate)
    useEffect(() => {
        runTranslateRef.current = runTranslate
    }, [runTranslate])

    useEffect(() => {
        runPicker(false)
        return () => {
            pickerAbortRef.current?.abort()
            translateAbortRef.current?.abort()
        }
    }, [runPicker])

    useEffect(() => {
        const handler = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                onHide()
            }
        }
        document.addEventListener('keydown', handler)
        return () => document.removeEventListener('keydown', handler)
    }, [onHide])

    const onSelectCandidate = useCallback(
        (index: number) => {
            setActiveIndex(index)
            const c = candidates[index]
            if (c) runTranslate(c)
        },
        [candidates, runTranslate]
    )

    const onExpandContext = useCallback(() => {
        setWideUsed(true)
        runPicker(true)
    }, [runPicker])

    return {
        ctx,
        candidates,
        activeIndex,
        pickerLoading,
        pickerError,
        translation,
        translating,
        translateError,
        wideUsed,
        runPicker,
        onSelectCandidate,
        onExpandContext,
    }
}
