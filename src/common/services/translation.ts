/** """管理单次翻译的流式更新、缓存和历史，仅保存完整成功的结果。""" */
import { LRUCache } from 'lru-cache'
import { getTranslationPlan, translate, TranslationPlan, TranslateQuery } from '../translate'
import { checkAbort } from '../stream'
import type { ISettings } from '../types'
import type { LangCode } from '../lang'
import type { Action } from './db'
import { historyService } from './history'

export interface TranslationResult {
    text: string
    wordMode: boolean
}

export interface TranslationInput {
    text: string
    selectedWord: string
    sourceLang: LangCode
    targetLang: LangCode
    action: Action
    settings: ISettings
    signal: AbortSignal
    retry?: boolean
    onProgress(result: TranslationResult): void
}

const cache = new LRUCache<string, TranslationResult>({ max: 500 })

/** Include all prompt and routing choices, never credentials. */
function cacheKey(input: TranslationInput, plan: TranslationPlan) {
    const { text, selectedWord, action, sourceLang, targetLang } = input
    const { provider, model, endpoint, thinking } = plan
    return JSON.stringify([
        provider,
        model,
        endpoint,
        thinking,
        action.id,
        action.mode,
        action.rolePrompt,
        action.commandPrompt,
        action.outputRenderingFormat,
        sourceLang,
        targetLang,
        text,
        selectedWord,
    ])
}

/** Coalesce display updates within a single request. */
function streamState(input: TranslationInput) {
    let result: TranslationResult = { text: '', wordMode: false }
    let timer: ReturnType<typeof setTimeout> | undefined
    let reason = ''
    let error = ''
    const active = () => !input.signal.aborted && !reason && !error
    const flush = () => {
        timer = undefined
        if (active()) input.onProgress(result)
    }
    const query: TranslateQuery = {
        action: input.action,
        mode: input.action.mode === 'big-bang' ? undefined : input.action.mode,
        text: input.text,
        selectedWord: input.selectedWord,
        signal: input.signal,
        detectFrom: input.sourceLang,
        detectTo: input.targetLang,
        onMessage: async ({ content, isFullText, isWordMode }) => {
            if (!active() || !content) return
            result = { text: isFullText ? content : result.text + content, wordMode: isWordMode }
            if (!timer) timer = setTimeout(flush, 120)
        },
        onFinish: (value) => {
            if (!reason) reason = value
        },
        onError: (value) => {
            error ||= value || 'Translation failed'
        },
    }
    return { query, dispose: () => clearTimeout(timer), finish: () => complete(result, reason, error) }
}

/** Reject interrupted and unsuccessful streams. */
function complete(result: TranslationResult, reason: string, error: string) {
    if (error) throw new Error(error)
    if (!['stop', 'end_turn', 'eos'].includes(reason)) throw new Error(reason || 'Incomplete translation')
    if (!result.text.trim()) throw new Error('The model returned no content.')
    return result
}

/** Record the same route and text the user received. */
function saveHistory(input: TranslationInput, plan: TranslationPlan, result: TranslationResult) {
    const { text, sourceLang, targetLang, action } = input
    void historyService
        .create({
            text,
            sourceLang,
            targetLang,
            translatedText: result.text,
            wordMode: result.wordMode,
            provider: plan.provider,
            engineModel: plan.model,
            actionId: action.id,
            actionName: action.name,
            actionMode: action.mode,
        })
        .catch((error) => console.error('Failed to persist history', error))
}

/** Run one isolated translation to a terminal state. */
export async function runTranslation(input: TranslationInput): Promise<TranslationResult> {
    checkAbort(input.signal)
    const stream = streamState(input)
    try {
        const plan = await getTranslationPlan(stream.query, input.settings)
        checkAbort(input.signal)
        const key = cacheKey(input, plan)
        let result = input.retry ? undefined : cache.get(key)
        if (!result) {
            await translate(stream.query, plan)
            checkAbort(input.signal)
            result = stream.finish()
            cache.set(key, result)
        }
        saveHistory(input, plan, result)
        return result
    } finally {
        stream.dispose()
    }
}
