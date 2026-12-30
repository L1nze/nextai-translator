/** """Provide userscript settings and HTTP access.""" */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { ISettingsStorage } from '../types'

export const userscriptStorage: ISettingsStorage = {
    /** Read requested values from the script manager. */
    async get(keys) {
        const result: Record<string, unknown> = {}
        for (const key of keys) {
            result[key] = await GM.getValue(key, null)
        }
        return result
    },

    /** Save values through the script manager. */
    async set(items) {
        for (const [key, value] of Object.entries(items)) {
            if (value !== undefined) await GM.setValue(key, value)
        }
    },
}

async function getStreamText(stream: ReadableStream) {
    const reader = stream.getReader()
    const { value } = await reader.read()
    const str = new TextDecoder().decode(value)
    reader.releaseLock()
    return str
}

export async function userscriptFetch(url: string, { body, headers, method, signal }: RequestInit): Promise<Response> {
    // eslint-disable-next-line camelcase
    const isSupportStreaming = (GM_xmlhttpRequest as any)?.RESPONSE_TYPE_STREAM === 'stream' ? true : false
    return new Promise((resolve) => {
        const handle = GM_xmlhttpRequest({
            url,
            data: body as string,
            headers: headers as any,
            method: method as any,
            responseType: (isSupportStreaming ? 'stream' : 'text') as any,
            onreadystatechange: async (r) => {
                Object.assign(r, { status: r.status })
                if (isSupportStreaming) {
                    if (r.readyState === XMLHttpRequest.HEADERS_RECEIVED) {
                        resolve({
                            ...r,
                            body: r.response,
                            json: async () => JSON.parse(await getStreamText(r.response)),
                            text: async () => await getStreamText(r.response),
                        } as any as Response)
                    }
                } else {
                    if (r.readyState === XMLHttpRequest.DONE) {
                        resolve({
                            ...r,
                            body: new ReadableStream({
                                start(controller) {
                                    const str = new TextEncoder().encode(r.response)
                                    controller.enqueue(str)
                                },
                            }),
                            text: () => r.response,
                            json: () => JSON.parse(r.response),
                        } as any as Response)
                    }
                }
            },
        })
        signal?.addEventListener('abort', () => {
            handle.abort()
        })
    })
}
