/** """验证实际模型、缓存隔离、取消与失败时的持久化行为。""" */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { runTranslation } from './translation'
import { ISettings } from '../types'
import { IMessageRequest } from '../engines/interfaces'
import { getEngine } from '../engines'
import { historyService } from './history'

vi.mock('./history', () => ({ historyService: { create: vi.fn().mockResolvedValue({}) } }))
vi.mock('../engines', async (original) => ({
    ...(await original<typeof import('../engines')>()),
    getEngine: vi.fn(),
}))

const send = vi.fn()
const settings = {
    provider: 'Volcengine',
    polishingSummarizeUseSeparateProvider: true,
    polishingSummarizeProvider: 'Custom',
    polishingSummarizeAPIModel: 'model-A',
    customAPIURL: 'https://mock.invalid',
    deepSeekAPIModel: 'default-deepseek',
} as ISettings

/** Create a request with isolated callbacks. */
function request(text: string) {
    return {
        text,
        sourceLang: 'en' as const,
        targetLang: 'zh-Hans' as const,
        action: { mode: 'summarize' as const, id: 3, name: 'Summarize', idx: 1, createdAt: '', updatedAt: '' },
        settings,
        selectedWord: '',
        signal: new AbortController().signal,
        onProgress: vi.fn(),
    }
}

beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(getEngine).mockReturnValue({
        sendMessage: send,
        getModel: async () => settings.deepSeekAPIModel,
    } as unknown as ReturnType<typeof getEngine>)
    send.mockImplementation(async (q: IMessageRequest) => {
        await q.onMessage({ content: q.modelOverride || 'default', role: 'assistant' })
        q.onFinished('stop')
    })
})

describe('translation session', () => {
    it('refreshes a cached result on retry and reuses the replacement', async () => {
        const original = request('explicit retry')
        await runTranslation(original)
        send.mockImplementationOnce(async (q: IMessageRequest) => {
            await q.onMessage({ content: 'new result', role: 'assistant' })
            q.onFinished('stop')
        })
        await runTranslation({ ...original, retry: true })
        expect((await runTranslation(original)).text).toBe('new result')
        expect(send).toHaveBeenCalledTimes(2)
    })

    it('uses the effective model for dispatch, history and cache', async () => {
        const input = request('compare models')
        await runTranslation(input)
        await runTranslation(input)
        const other = { ...settings, polishingSummarizeAPIModel: 'model-B' }
        const output = await runTranslation({ ...input, settings: other })
        expect(send).toHaveBeenCalledTimes(2)
        expect(output.text).toBe('model-B')
        expect(historyService.create).toHaveBeenLastCalledWith(
            expect.objectContaining({
                provider: 'Custom',
                engineModel: 'model-B',
                translatedText: 'model-B',
            })
        )
    })

    it('does not use another provider’s summary model for action overrides', async () => {
        const input = request('action model')
        await runTranslation({ ...input, action: { ...input.action, provider: 'DeepSeek' } })
        expect(historyService.create).toHaveBeenCalledWith(
            expect.objectContaining({
                provider: 'DeepSeek',
                engineModel: 'default-deepseek',
            })
        )
    })

    it('rejects and never stores an incomplete stream', async () => {
        const input = request('partial')
        send.mockImplementationOnce(async (q: IMessageRequest) => {
            await q.onMessage({ content: 'partial', role: 'assistant' })
            q.onError('network down')
            q.onFinished('error')
        })
        await expect(runTranslation(input)).rejects.toThrow('network down')
        expect(historyService.create).not.toHaveBeenCalled()
        expect((await runTranslation(input)).text).toBe('model-A')
        expect(send).toHaveBeenCalledTimes(2)
    })

    it('drops callbacks after cancellation and never stores their text', async () => {
        const controller = new AbortController()
        const input = { ...request('abort'), signal: controller.signal }
        send.mockImplementationOnce(async (q: IMessageRequest) => {
            controller.abort()
            await q.onMessage({ content: 'late', role: 'assistant', isFullText: true })
            q.onFinished('stop')
        })
        await expect(runTranslation(input)).rejects.toMatchObject({ name: 'AbortError' })
        expect(input.onProgress).not.toHaveBeenCalled()
        expect(historyService.create).not.toHaveBeenCalled()
    })

    it('ignores duplicate completion and blocks truncated responses', async () => {
        const input = request('length')
        send.mockImplementationOnce(async (q: IMessageRequest) => {
            await q.onMessage({ content: 'short', role: 'assistant' })
            q.onFinished('length')
            q.onFinished('stop')
        })
        await expect(runTranslation(input)).rejects.toThrow('length')
        expect(historyService.create).not.toHaveBeenCalled()
    })
})
