/** """验证原生网络错误、取消与跨分片中文解码。""" */
import { describe, expect, it, vi } from 'vitest'
import { fetchSSE } from './utils'

const hooks = () => ({ onMessage: vi.fn(), onError: vi.fn() })

describe('stream transport', () => {
    it('decodes multibyte text across chunk boundaries', async () => {
        const bytes = new TextEncoder().encode('data: 你好\n\ndata: 2\n\n')
        const body = new ReadableStream({
            start(controller) {
                for (const byte of bytes) controller.enqueue(Uint8Array.of(byte))
                controller.close()
            },
        })
        const callbacks = hooks()
        await fetchSSE('mock', { ...callbacks, fetcher: async () => new Response(body) })
        expect(callbacks.onMessage.mock.calls).toEqual([['你好'], ['2']])
    })

    it('rejects native network errors even when no SSE event arrives', async () => {
        const fetcher = vi.fn().mockRejectedValue('network unavailable')
        await expect(fetchSSE('mock', { ...hooks(), fetcher })).rejects.toThrow('network unavailable')
    })

    it('does not dispatch a pre-cancelled request', async () => {
        const controller = new AbortController()
        controller.abort('stop')
        const fetcher = vi.fn().mockResolvedValue(new Response(''))
        await expect(fetchSSE('mock', { ...hooks(), fetcher, signal: controller.signal })).rejects.toMatchObject({
            name: 'AbortError',
        })
        expect(fetcher).not.toHaveBeenCalled()
    })
})
