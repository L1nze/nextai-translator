import { beforeEach, describe, expect, it, vi } from 'vitest'
import { getSettings } from './utils'

const mocks = vi.hoisted(() => ({
    getConfigContent: vi.fn(),
    clearConfigCache: vi.fn(),
    writeTextFile: vi.fn(),
    rename: vi.fn(),
}))

vi.mock('@/tauri/bindings', () => ({
    commands: {
        getConfigContent: mocks.getConfigContent,
        clearConfigCache: mocks.clearConfigCache,
    },
}))

vi.mock('@tauri-apps/plugin-fs', () => ({
    BaseDirectory: { AppConfig: 'AppConfig', Desktop: 'Desktop' },
    writeTextFile: mocks.writeTextFile,
    rename: mocks.rename,
}))

describe('settings migrations', () => {
    beforeEach(() => {
        vi.clearAllMocks()
        Object.assign(window, { __TAURI__: {} })
        let stored = {
            provider: 'Volcengine',
            alwaysShowIcons: true,
            showSelectionIcon: true,
            themeType: 'dark',
        }
        mocks.getConfigContent.mockImplementation(async () => JSON.stringify(stored))
        mocks.writeTextFile.mockImplementation(async (_path: string, content: string) => {
            stored = JSON.parse(content)
        })
        mocks.rename.mockResolvedValue(undefined)
        mocks.clearConfigCache.mockResolvedValue(undefined)
    })

    it('disables selection icons once and defaults polishing thinking on', async () => {
        const settings = await getSettings()

        expect(settings.alwaysShowIcons).toBe(false)
        expect(settings.showSelectionIcon).toBe(false)
        expect(settings.polishingSummarizeThinkingEnabled).toBe(true)
        expect(settings.themeType).toBe('dark')
        expect(mocks.writeTextFile).toHaveBeenCalledTimes(1)
        const persisted = JSON.parse(mocks.writeTextFile.mock.calls[0][1])
        expect(persisted).toMatchObject({ alwaysShowIcons: false, showSelectionIcon: false, themeType: 'dark' })
        expect(mocks.clearConfigCache).toHaveBeenCalledTimes(1)

        mocks.writeTextFile.mockClear()
        mocks.clearConfigCache.mockClear()
        await getSettings()
        expect(mocks.writeTextFile).not.toHaveBeenCalled()
        expect(mocks.clearConfigCache).not.toHaveBeenCalled()
    })
})
