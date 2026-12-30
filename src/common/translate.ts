/* eslint-disable camelcase */
import { ISettings } from './types'
export { QuoteProcessor } from './quoteProcessor'
import { getLangConfig, getLangName, LangCode } from '../common/lang'
import { Action } from './services/db'
import { codeBlock, oneLine, oneLineTrim } from 'common-tags'
import { FALLBACK_PROVIDER, FREE_MT_PROVIDERS, getEngine, providerToEngine } from './engines'
import { getSettings } from './utils'

export type TranslateMode = 'translate' | 'polishing' | 'summarize' | 'analyze' | 'explain-code' | 'big-bang'
export type APIModel =
    | 'gpt-3.5-turbo-1106'
    | 'gpt-3.5-turbo'
    | 'gpt-3.5-turbo-0301'
    | 'gpt-3.5-turbo-0613'
    | 'gpt-3.5-turbo-16k'
    | 'gpt-3.5-turbo-16k-0613'
    | 'gpt-4'
    | 'gpt-4-0314'
    | 'gpt-4-0613'
    | 'gpt-4-32k'
    | 'gpt-4-32k-0314'
    | 'gpt-4-32k-0613'
    | string

interface BaseTranslateQuery {
    text: string
    writing?: boolean
    selectedWord?: string
    detectFrom: LangCode
    detectTo: LangCode
    mode?: Exclude<TranslateMode, 'big-bang'>
    action: Action
    onMessage: (message: { content: string; role: string; isWordMode: boolean; isFullText?: boolean }) => Promise<void>
    onError: (error: string) => void
    onFinish: (reason: string) => void
    onStatusCode?: (statusCode: number) => void
    signal: AbortSignal
}

type TranslateQueryBigBang = Omit<
    BaseTranslateQuery,
    'mode' | 'action' | 'selectedWord' | 'detectFrom' | 'detectTo'
> & {
    mode: 'big-bang'
    articlePrompt: string
}

export type TranslateQuery = BaseTranslateQuery | TranslateQueryBigBang

export interface TranslateResult {
    text?: string
    from?: string
    to?: string
    error?: string
}

export const isAWord = (langCode: string, text: string) => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { Segmenter } = Intl as any
    if (!Segmenter) {
        return false
    }
    const segmenter = new Segmenter(langCode, { granularity: 'word' })
    const iterator = segmenter.segment(text)[Symbol.iterator]()
    return iterator.next().value?.segment === text
}

const chineseLangCodes = ['zh-Hans', 'zh-Hant', 'lzh', 'yue', 'jdbhw', 'xdbhw']

/** Resolve the provider and model once for this request. */
export async function getTranslationPlan(query: TranslateQuery, settings: ISettings) {
    const action = query.mode === 'big-bang' ? undefined : query.action
    const summary = query.mode === 'polishing' || query.mode === 'summarize'
    const separate = summary && settings.polishingSummarizeUseSeparateProvider
    const modeProvider = separate ? settings.polishingSummarizeProvider : undefined
    const selected = action?.provider || modeProvider || settings.provider
    const provider = Object.prototype.hasOwnProperty.call(providerToEngine, selected) ? selected : FALLBACK_PROVIDER
    const engine = getEngine(provider, settings)
    const free = FREE_MT_PROVIDERS.has(provider)
    const modeModel = separate && modeProvider === provider ? settings.polishingSummarizeAPIModel : undefined
    const override = free ? undefined : action?.apiModel || modeModel
    const model = override || (await engine.getModel())
    const endpoint = provider === 'Custom' ? [settings.customAPIURL, settings.customAPIURLPath] : undefined
    const thinking = summary && !!settings.polishingSummarizeThinkingEnabled
    return { engine, provider, model, endpoint, thinking, free }
}

export type TranslationPlan = Awaited<ReturnType<typeof getTranslationPlan>>

/** Build prompts and dispatch to the selected engine. */
export async function translate(query: TranslateQuery, plan?: TranslationPlan) {
    const route = plan ?? (await getTranslationPlan(query, await getSettings()))
    if (query.signal.aborted) return
    let rolePrompt = ''
    let commandPrompt = ''
    let contentPrompt = query.text
    let isWordMode = false
    const isFreeMTProvider = route.free

    if (query.mode === 'big-bang') {
        rolePrompt = oneLine`
        You are a professional writer
        and you will write ${query.articlePrompt}
        based on the given words`
        commandPrompt = oneLine`
        Write ${query.articlePrompt} of no more than 160 words.
        The article must contain the words in the following text.
        The more words you use, the better`
    } else if (!isFreeMTProvider) {
        const sourceLangCode = query.detectFrom
        const targetLangCode = query.detectTo
        const sourceLangName = getLangName(sourceLangCode)
        const targetLangName = getLangName(targetLangCode)
        const toChinese = chineseLangCodes.indexOf(targetLangCode) >= 0
        const targetLangConfig = getLangConfig(targetLangCode)
        const sourceLangConfig = getLangConfig(sourceLangCode)
        rolePrompt = targetLangConfig.rolePrompt

        switch (query.action.mode) {
            case null:
            case undefined:
                if (
                    (query.action.rolePrompt ?? '').includes('${text}') ||
                    (query.action.commandPrompt ?? '').includes('${text}')
                ) {
                    contentPrompt = ''
                } else {
                    contentPrompt = query.text
                }
                rolePrompt = (query.action.rolePrompt ?? '')
                    .replace('${sourceLang}', sourceLangName)
                    .replace('${targetLang}', targetLangName)
                    .replace('${text}', query.text)
                commandPrompt = (query.action.commandPrompt ?? '')
                    .replace('${sourceLang}', sourceLangName)
                    .replace('${targetLang}', targetLangName)
                    .replace('${text}', query.text)
                if (query.action.outputRenderingFormat) {
                    commandPrompt =
                        `(Requirements: The output format must be ${query.action.outputRenderingFormat}) ` +
                        commandPrompt
                }
                break
            case 'translate':
                commandPrompt = targetLangConfig.genCommandPrompt(sourceLangConfig)
                contentPrompt = query.text
                if (!query.writing && query.text.length < 5 && toChinese) {
                    // 当用户的默认语言为中文时，查询中文词组（不超过5个字），展示多种翻译结果，并阐述适用语境。
                    rolePrompt = codeBlock`
                    ${oneLineTrim`
                    你是一个翻译引擎，
                    请将给到的文本翻译成${targetLangName}。
                    请列出3种（如果有）最常用翻译结果：单词或短语，
                    并列出对应的适用语境（用中文阐述）、音标或转写、词性、双语示例。
                    按照下面格式用中文阐述：`}
                        ${oneLineTrim`
                        <序号><单词或短语> · /<${targetLangConfig.phoneticNotation}>/
                        `}
                        [<词性缩写>] <适用语境（用中文阐述）>
                        例句：<例句>(例句翻译)
                    `
                    commandPrompt = ''
                }
                if (!query.writing && isAWord(sourceLangCode, query.text.trim())) {
                    isWordMode = true
                    if (toChinese) {
                        // 单词模式，可以更详细的翻译结果，包括：音标、词性、含义、双语示例。
                        rolePrompt = codeBlock`
                        ${oneLineTrim`
                        你是一个翻译引擎，请翻译给出的文本，只需要翻译不需要解释。
                        当且仅当文本只有一个单词时，
                        请给出单词原始形态（如果有）、
                        单词的语种、
                        ${targetLangConfig.phoneticNotation && '对应的音标或转写、'}
                        所有含义（含词性）、
                        双语示例，至少三条例句。
                        如果你认为单词拼写错误，请提示我最可能的正确拼写，
                        否则请严格按照下面格式给到翻译结果：
                        `}
                            <单词>
                            [<语种>]· / ${targetLangConfig.phoneticNotation && `<${targetLangConfig.phoneticNotation}>`}
                            [<词性缩写>] <中文含义>]
                            例句：
                            <序号><例句>(例句翻译)
                            词源：
                            <词源>
                        `
                        commandPrompt = '好的，我明白了，请给我这个单词。'
                        contentPrompt = `单词是：${query.text}`
                    } else {
                        const isSameLanguage = sourceLangCode === targetLangCode
                        rolePrompt = codeBlock`${oneLine`
                            You are a professional translation engine.
                            Please translate the text into ${targetLangName} without explanation.
                            When the text has only one word,
                            please act as a professional
                            ${sourceLangName}-${targetLangName} dictionary,
                            and list the original form of the word (if any),
                            the language of the word,
                            ${
                                targetLangConfig.phoneticNotation &&
                                'the corresponding phonetic notation or transcription, '
                            }
                            all senses with parts of speech,
                            ${isSameLanguage ? '' : 'bilingual '}
                            sentence examples (at least 3) and etymology.
                            If you think there is a spelling mistake,
                            please tell me the most possible correct word
                            otherwise reply in the following format:
                            `}
<word> (<original form>)
${oneLine`
[<language>]· /
${targetLangConfig.phoneticNotation && `<${targetLangConfig.phoneticNotation}>`}
`}
${oneLine`
[<part of speech>]
${isSameLanguage ? '' : '<translated meaning> / '}
<meaning in source language>
`}
Examples:
<index>. <sentence>(<sentence translation>)
Etymology:
<etymology>`
                        commandPrompt = 'I understand. Please give me the word.'
                        contentPrompt = `The word is: ${query.text}`
                    }
                }
                if (!query.writing && query.selectedWord) {
                    rolePrompt = codeBlock`
${oneLine`
You are an expert in the semantic syntax of the ${sourceLangName} language,
and you are teaching me the ${sourceLangName} language.
I will give you a sentence in ${sourceLangName} and a word from that sentence.
${
    sourceLangConfig.phoneticNotation &&
    'Firstly, provide the corresponding phonetic notation or transcription of the word in ' + sourceLangName + '.'
}
Then, help me explain in ${targetLangName} what the word means in the sentence, what the sentence itself means,
and whether the word is part of an idiom in the sentence. If it is, explain the idiom in the sentence.
Provide 3 to 5 examples in ${sourceLangName} with the same meaning, and explain these examples in ${targetLangName}.
The answer should follow the format below:
`}

${oneLine`<word> · /${sourceLangConfig.phoneticNotation && `<${sourceLangConfig.phoneticNotation}>`}/ `}
${oneLine`<the remaining part>`}

If you understand, say "yes", and then we will begin.`
                    commandPrompt = 'Yes, I understand. Please give me the sentence and the word.'
                    contentPrompt = `the sentence is: ${query.text}\n\nthe word is: ${query.selectedWord}`
                }
                break
            case 'polishing':
                rolePrompt = 'You are an expert translator, translate directly without explanation.'
                commandPrompt = `Please edit the following sentences in ${sourceLangName} to improve clarity, conciseness, and coherence, making them match the expression of native speakers.`
                contentPrompt = query.text
                break
            case 'summarize':
                rolePrompt =
                    "You are a professional text summarizer, you can only summarize the text, don't interpret it."
                commandPrompt = oneLine`
                Please summarize this text in the most concise language
                and must use ${targetLangName} language!`
                contentPrompt = query.text
                break
            case 'analyze':
                rolePrompt = 'You are a professional translation engine and grammar analyzer.'
                commandPrompt = oneLine`
                Please translate this text to ${targetLangName}
                and explain the grammar in the original text using ${targetLangName}.`
                contentPrompt = query.text
                break
            case 'explain-code':
                rolePrompt =
                    'You are a code explanation engine that can only explain code but not interpret or translate it. Also, please report bugs and errors (if any).'
                commandPrompt = oneLine`
                explain the provided code,
                regex or script in the most concise language
                and must use ${targetLangName} language!
                You may use Markdown.
                If the content is not code,
                return an error message.
                If the code has obvious errors, point them out.`
                contentPrompt = '```\n' + query.text + '\n```'
                break
        }
    }

    if (contentPrompt && !isFreeMTProvider) {
        commandPrompt = `Only reply the result and nothing else. ${commandPrompt}:\n\n${contentPrompt.trimEnd()}`
    }

    await route.engine.sendMessage({
        signal: query.signal,
        rolePrompt,
        commandPrompt,
        modelOverride: route.free ? undefined : route.model,
        sourceText: query.text,
        fromLang: query.mode === 'big-bang' ? undefined : query.detectFrom,
        toLang: query.mode === 'big-bang' ? undefined : query.detectTo,
        mode: query.mode,
        onMessage: async (message) => {
            await query.onMessage({ ...message, isWordMode })
        },
        onFinished: (reason) => {
            query.onFinish(reason)
        },
        onError: (error) => {
            query.onError(error)
        },
        onStatusCode: (statusCode) => {
            query.onStatusCode?.(statusCode)
        },
    })
}
