/** """验证流式响应的终止、截断、末包正文和错误处理。""" */
/* eslint-disable camelcase */
import { describe, it, vi, expect } from 'vitest'
import { Custom } from './custom'
import { ISettings } from '../types'

const network = vi.hoisted(() => vi.fn())
vi.mock('../universal-fetch', () => ({ getUniversalFetch: () => network }))

/** Drive the actual decoder using an in-memory SSE response. */
async function receive(events: unknown[], responses = false) {
    const stream = events.map(
        (event) => 'data: ' + (typeof event === 'string' ? event : JSON.stringify(event)) + '\n\n'
    )
    network.mockResolvedValueOnce(new Response(stream.join('')))
    const engine = new Custom({
        customAPIURL: 'https://mock.invalid',
        customAPIURLPath: responses ? '/v1/responses' : '/v1/chat/completions',
        customAPIModel: 'model',
    } as ISettings)
    const messages: string[] = []
    const onFinished = vi.fn()
    const onError = vi.fn()
    await engine.sendMessage({
        rolePrompt: '',
        commandPrompt: 'test',
        signal: new AbortController().signal,
        onMessage: async ({ content }) => {
            messages.push(content)
        },
        onFinished,
        onError,
    })
    return { messages, onFinished, onError }
}

describe('stream completion', () => {
    it('keeps a final delta in the same event as stop', async () => {
        const result = await receive([{ choices: [{ delta: { content: 'last' }, finish_reason: 'stop' }] }, '[DONE]'])
        expect(result.messages).toEqual(['last'])
        expect(result.onFinished).toHaveBeenCalledTimes(1)
    })

    it('does not repeat full response text on completion', async () => {
        const result = await receive(
            [
                { type: 'response.output_text.done', text: 'once' },
                { type: 'response.completed', response: { output_text: 'once' } },
            ],
            true
        )
        expect(result.messages).toEqual(['once'])
    })

    it('reports an incomplete stream once', async () => {
        const result = await receive([{ choices: [{ delta: { content: 'partial' } }] }])
        expect(result.onError).toHaveBeenCalledTimes(1)
        expect(result.onFinished).toHaveBeenCalledWith('error')
    })

    it('does not let a trailing done marker mask an error', async () => {
        const result = await receive([{ error: { message: 'quota' } }, '[DONE]'])
        expect(result.onError).toHaveBeenCalledWith('quota')
        expect(result.onFinished).toHaveBeenCalledWith('error')
    })
})
