/** """测试桌面设置迁移和局部更新。""" */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { getSettings, setSettings } from './utils'

const commands = vi.hoisted(() => ({ getConfigContent: vi.fn(), saveConfig: vi.fn() }))
vi.mock('@/tauri/bindings', () => ({ commands }))

describe('settings migrations', () => {
    beforeEach(() => {
        vi.clearAllMocks()
        Object.assign(window, { __TAURI__: {} })
        let stored = { provider: 'Volcengine', alwaysShowIcons: true, showSelectionIcon: true, themeType: 'dark' }
        commands.getConfigContent.mockImplementation(async () => ({ status: 'ok', data: JSON.stringify(stored) }))
        commands.saveConfig.mockImplementation(async (patch: string) => {
            stored = { ...stored, ...JSON.parse(patch) }
            return { status: 'ok' }
        })
    })

    it('disables selection icons once and defaults polishing thinking on', async () => {
        const settings = await getSettings()
        expect(settings.alwaysShowIcons).toBe(false)
        expect(settings.showSelectionIcon).toBe(false)
        expect(settings.polishingSummarizeThinkingEnabled).toBe(true)
        expect((await getSettings()).themeType).toBe('dark')
        expect(commands.saveConfig).toHaveBeenCalledTimes(1)
        expect(JSON.parse(commands.saveConfig.mock.calls[0][0])).toEqual({
            alwaysShowIcons: false,
            showSelectionIcon: false,
        })
    })

    it('sends a single patch without undefined fields or a stale snapshot', async () => {
        await setSettings({ hotkey: undefined, autoTranslate: false })
        expect(commands.getConfigContent).not.toHaveBeenCalled()
        expect(commands.saveConfig).toHaveBeenCalledWith('{"autoTranslate":false}')
    })

    it('reports native read and write failures', async () => {
        commands.getConfigContent.mockResolvedValueOnce({ status: 'error', error: 'read failed' })
        commands.saveConfig.mockResolvedValueOnce({ status: 'error', error: 'write failed' })
        await expect(getSettings()).rejects.toThrow('read failed')
        await expect(setSettings({ autoTranslate: true })).rejects.toThrow('write failed')
    })
})
