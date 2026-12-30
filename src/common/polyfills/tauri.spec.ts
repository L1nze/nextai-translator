import { beforeEach, describe, expect, it, vi } from 'vitest'

const { invokeMock } = vi.hoisted(() => ({ invokeMock: vi.fn() }))

vi.mock('@/tauri/bindings', () => ({
    commands: {
        getConfigContent: vi.fn().mockResolvedValue({
            status: 'ok',
            data: '{"proxy":{"enabled":false},"alwaysShowIcons":false,"showSelectionIcon":false}',
        }),
    },
}))

describe('tauriFetch response body protocol', () => {
    beforeEach(() => {
        Object.assign(window, {
            __TAURI__: {},
            __TAURI_INTERNALS__: {
                invoke: invokeMock,
                transformCallback: vi.fn().mockReturnValue(1),
                unregisterCallback: vi.fn(),
            },
        })
        invokeMock.mockReset()
        const body = Array.from(new TextEncoder().encode('{"translation":"译者"}'))
        let bodyReads = 0
        invokeMock.mockImplementation(async (command: string) => {
            switch (command) {
                case 'plugin:http|fetch':
                    return 11
                case 'plugin:http|fetch_send':
                    return {
                        status: 200,
                        statusText: 'OK',
                        url: 'https://translate.volcengine.com/crx/translate/v1/',
                        headers: [['content-type', 'application/json']],
                        rid: 22,
                    }
                case 'plugin:http|fetch_read_body':
                    bodyReads += 1
                    return bodyReads === 1 ? [...body, 0] : [1]
                case 'plugin:http|fetch_cancel':
                case 'plugin:http|fetch_cancel_body':
                    return undefined
                default:
                    throw new Error(`Unexpected command: ${command}`)
            }
        })
    })

    it('reads each native chunk until the end marker', async () => {
        const { getUniversalFetch } = await import('../universal-fetch')
        const response = await getUniversalFetch()('https://translate.volcengine.com/crx/translate/v1/', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ text: 'translator' }),
        })
        const result = await Promise.race([
            response.json(),
            new Promise<'timeout'>((resolve) => setTimeout(() => resolve('timeout'), 100)),
        ])

        expect(result).toEqual({ translation: '译者' })
        const readBodyArgs = invokeMock.mock.calls
            .filter(([command]) => command === 'plugin:http|fetch_read_body')
            .map(([, args]) => args)
        expect(readBodyArgs).toEqual([{ rid: 22 }, { rid: 22 }])
    })
})
