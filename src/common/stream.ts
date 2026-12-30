/** """统一流式请求，顺序解析 SSE，支持取消并保留跨分片字符。""" */
import { createParser } from 'eventsource-parser'
import { getUniversalFetch } from './universal-fetch'

interface StreamOptions extends RequestInit {
    onMessage(data: string): Promise<void>
    onError(error: unknown): void
    isDone?: () => boolean
    onStatusCode?: (status: number) => void
    fetcher?: (input: string, options: RequestInit) => Promise<Response>
}

/** Normalize desktop and browser cancellation. */
export function checkAbort(signal?: AbortSignal | null) {
    if (signal?.aborted) throw new DOMException('Request cancelled', 'AbortError')
}

/** Preserve HTTP errors including plain text. */
async function readError(response: Response) {
    const body = await response.text()
    try {
        return JSON.parse(body)
    } catch {
        return body || `HTTP ${response.status}`
    }
}

/** Decode UTF-8 once per stream and deliver events in order. */
async function readEvents(body: ReadableStream<Uint8Array>, options: StreamOptions) {
    const reader = body.getReader()
    const decoder = new TextDecoder()
    const messages: string[] = []
    const parser = createParser((event) => {
        if (event.type === 'event') messages.push(event.data)
    })
    const cancel = () => void reader.cancel().catch(() => undefined)
    options.signal?.addEventListener('abort', cancel, { once: true })
    try {
        for (;;) {
            const { done, value } = await reader.read()
            checkAbort(options.signal)
            parser.feed(decoder.decode(value, { stream: !done }))
            for (const message of messages) {
                checkAbort(options.signal)
                await options.onMessage(message)
                if (options.isDone?.()) return
            }
            messages.length = 0
            if (done) break
        }
    } finally {
        options.signal?.removeEventListener('abort', cancel)
        cancel()
        reader.releaseLock()
    }
}

/** Use the same cancellable transport as regular requests. */
export async function fetchSSE(input: string, options: StreamOptions) {
    const { onMessage, onError, onStatusCode, isDone, fetcher = getUniversalFetch(), ...init } = options
    const { signal } = init
    checkAbort(signal)
    try {
        const response = await fetcher(input, init)
        checkAbort(signal)
        onStatusCode?.(response.status)
        if (!response.ok) {
            const error = await readError(response)
            checkAbort(signal)
            return onError(error)
        }
        if (!response.body) throw new Error('Empty response body')
        await readEvents(response.body, { signal, onMessage, onError, isDone })
    } catch (error) {
        checkAbort(signal)
        throw error instanceof Error ? error : new Error(String(error))
    }
}
