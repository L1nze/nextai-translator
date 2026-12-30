/* eslint-disable @typescript-eslint/no-explicit-any */
import { ISettings, ISettingsStorage } from './types'
import { OPENAI_CHAT_COMPLETIONS_API_PATH } from './openai-api-path'

// Kept for AbstractOpenAI: a Custom endpoint pointed at the official OpenAI
// host with the default path still negotiates the Responses API by model.
export const defaultAPIURL = 'https://api.openai.com'
export const defaultAPIURLPath = OPENAI_CHAT_COMPLETIONS_API_PATH
// A free service that works without keys or proxy out of the box.
export const defaultProvider = 'Volcengine'

export const defaultAutoTranslate = false
export const defaultTargetLanguage = 'zh-Hans'
export const defaultWritingTargetLanguage = 'en'
export const defaultReadSelectedWordsFromInputElementsText = false
export const defaulti18n = /^zh(-CN|-Hans|-SG)?$/i.test(navigator.language) ? 'zh-Hans' : 'en'

// Keep the storage key list in sync with ISettings.
const settingKeys: Record<keyof ISettings, number> = {
    automaticCheckForUpdates: 1,
    provider: 1,
    enableMica: 1,
    enableBackgroundBlur: 1,
    autoTranslate: 1,
    defaultTranslateMode: 1,
    defaultTargetLanguage: 1,
    alwaysShowIcons: 1,
    hotkey: 1,
    displayWindowHotkey: 1,
    ocrHotkey: 1,
    quickTranslatorHotkey: 1,
    writingTargetLanguage: 1,
    writingHotkey: 1,
    writingNewlineHotkey: 1,
    themeType: 1,
    i18n: 1,
    tts: 1,
    restorePreviousPosition: 1,
    runAtStartup: 1,
    readSelectedWordsFromInputElementsText: 1,
    allowUsingClipboardWhenSelectedTextNotAvailable: 1,
    autoCollect: 1,
    hideTheIconInTheDock: 1,
    languageDetectionEngine: 1,
    autoHideWindowWhenOutOfFocus: 1,
    proxy: 1,
    polishingSummarizeThinkingEnabled: 1,
    customAPIURL: 1,
    customAPIURLPath: 1,
    customAPIKey: 1,
    customAPIModel: 1,
    deepSeekAPIKey: 1,
    deepSeekAPIModel: 1,
    fontSize: 1,
    uiFontSize: 1,
    iconSize: 1,
    useCompactLookup: 1,
    showSelectionIcon: 1,
    polishingSummarizeUseSeparateProvider: 1,
    polishingSummarizeProvider: 1,
    polishingSummarizeAPIModel: 1,
}

// Stored settings may still point at providers that were removed from this
// build; map those back onto a working provider instead of crashing getEngine.
const KNOWN_PROVIDERS: ReadonlySet<string> = new Set([
    'GoogleTranslate',
    'Transmart',
    'Volcengine',
    'CNKI',
    'MyMemory',
    'DeepSeek',
    'Custom',
])

export async function getSettings(): Promise<ISettings> {
    const storage = await getSettingsStorage()
    const settings = (await storage.get(Object.keys(settingKeys))) as ISettings
    if (!settings.provider || !KNOWN_PROVIDERS.has(settings.provider)) {
        settings.provider = defaultProvider
    }
    if (settings.polishingSummarizeProvider && !KNOWN_PROVIDERS.has(settings.polishingSummarizeProvider)) {
        settings.polishingSummarizeProvider = undefined
    }
    if (settings.autoTranslate === undefined || settings.autoTranslate === null) {
        settings.autoTranslate = defaultAutoTranslate
    }
    if (!settings.defaultTranslateMode) {
        settings.defaultTranslateMode = 'translate'
    }
    if (!settings.defaultTargetLanguage) {
        settings.defaultTargetLanguage = defaultTargetLanguage
    }
    if (!settings.writingTargetLanguage) {
        settings.writingTargetLanguage = defaultWritingTargetLanguage
    }
    if (settings.alwaysShowIcons !== false || settings.showSelectionIcon !== false) {
        settings.alwaysShowIcons = false
        settings.showSelectionIcon = false
        await storage.set({ alwaysShowIcons: false, showSelectionIcon: false })
    }
    if (!settings.i18n) {
        settings.i18n = defaulti18n
    }
    if (
        settings.readSelectedWordsFromInputElementsText === undefined ||
        settings.readSelectedWordsFromInputElementsText === null
    ) {
        settings.readSelectedWordsFromInputElementsText = defaultReadSelectedWordsFromInputElementsText
    }
    if (!settings.themeType) {
        settings.themeType = 'followTheSystem'
    }
    if (settings.tts?.provider === 'EdgeTTS') {
        // The Edge TTS public endpoint no longer works, so route users who
        // had selected it onto the local engine.
        settings.tts = { ...settings.tts, provider: 'LocalTTS' }
    }
    if (settings.automaticCheckForUpdates === undefined || settings.automaticCheckForUpdates === null) {
        settings.automaticCheckForUpdates = true
    }
    if (settings.enableBackgroundBlur === undefined || settings.enableBackgroundBlur === null) {
        if (settings.enableMica !== undefined && settings.enableMica !== null) {
            settings.enableBackgroundBlur = settings.enableMica
        } else {
            settings.enableBackgroundBlur = false
        }
    }
    if (!settings.languageDetectionEngine) {
        // Local detection answers in microseconds without a network round
        // trip, which keeps the selection-to-first-token path fast; users who
        // prefer a remote detector can still pick one in Settings.
        settings.languageDetectionEngine = 'local'
    }
    if (!settings.proxy) {
        settings.proxy = {
            enabled: false,
            protocol: 'HTTP',
            server: '127.0.0.1',
            port: '1080',
            basicAuth: {
                username: '',
                password: '',
            },
            noProxy: 'localhost,127.0.0.1',
        }
    }
    if (!settings.customAPIURL) {
        settings.customAPIURL = ''
    }
    if (!settings.customAPIURLPath) {
        settings.customAPIURLPath = '/v1/chat/completions'
    }
    if (settings.fontSize === undefined || settings.fontSize === null) {
        settings.fontSize = 15
    }
    if (settings.uiFontSize === undefined || settings.uiFontSize === null) {
        settings.uiFontSize = 14
    }
    if (settings.iconSize === undefined || settings.iconSize === null) {
        settings.iconSize = 15
    }
    if (settings.hideTheIconInTheDock === undefined || settings.hideTheIconInTheDock === null) {
        settings.hideTheIconInTheDock = true
    }
    if (
        settings.polishingSummarizeThinkingEnabled === undefined ||
        settings.polishingSummarizeThinkingEnabled === null
    ) {
        settings.polishingSummarizeThinkingEnabled = true
    }
    return settings
}

export async function setSettings(settings: Partial<ISettings>) {
    const storage = await getSettingsStorage()
    await storage.set(settings)
}

/** Select the platform's settings store. */
async function getSettingsStorage(): Promise<ISettingsStorage> {
    if (isElectron()) {
        return (await import('./polyfills/electron')).electronStorage
    }
    if (isUserscript()) {
        return (await import('./polyfills/userscript')).userscriptStorage
    }
    return (await import('./polyfills/tauri')).tauriStorage
}

export const isElectron = () => {
    return navigator.userAgent.indexOf('Electron') >= 0
}

export const isTauri = () => {
    if (typeof window === 'undefined') {
        return false
    }
    return window['__TAURI__' as any] !== undefined
}

export const isDesktopApp = () => {
    return isElectron() || isTauri()
}

export const isUserscript = () => {
    // eslint-disable-next-line camelcase
    return typeof GM_info !== 'undefined'
}

// js to csv
export async function exportToCsv<T extends Record<string, string | number>>(filename: string, rows: T[]) {
    if (!rows.length) return
    filename += '.csv'
    const columns = Object.keys(rows[0])
    let csvFile = ''
    for (const key of columns) {
        csvFile += key + ','
    }
    csvFile += '\r\n'
    const processRow = function (row: T) {
        let s = ''
        for (const key of columns) {
            if (key === 'updatedAt') {
                s += '\t' + `${row[key]}` + ','
            } else {
                s += '"' + `${row[key]}` + '"' + ','
            }
        }
        return s + '\r\n'
    }

    for (let i = 0; i < rows.length; i++) {
        csvFile += processRow(rows[i])
    }

    if (isDesktopApp()) {
        const { BaseDirectory, writeTextFile } = await import('@tauri-apps/plugin-fs')
        try {
            return await writeTextFile(filename, csvFile, { baseDir: BaseDirectory.Desktop })
        } catch (e) {
            console.error(e)
        }
    } else {
        const link = document.createElement('a')
        if (link.download !== undefined) {
            link.setAttribute('href', 'data:text/csv;charset=utf-8,ufeff' + encodeURIComponent(csvFile))
            link.setAttribute('download', filename)
            // link.style.visibility = 'hidden'
            document.body.appendChild(link)
            link.click()
            document.body.removeChild(link)
        }
    }
}

export { fetchSSE } from './stream'

export function getAssetUrl(asset: string) {
    if (isUserscript()) {
        return asset
    }
    return new URL(asset, import.meta.url).href
}
export const isMacOS = navigator.userAgent.includes('Mac OS X')
export const isWindows = navigator.userAgent.includes('Windows')

/** Maps a provider name to its API key field in ISettings. */
export function getAPIKeyForProvider(provider: string, settings: ISettings): string | undefined {
    switch (provider) {
        case 'DeepSeek':
            return settings.deepSeekAPIKey
        case 'Custom':
            return settings.customAPIKey
        default:
            // Free machine-translation services need no key.
            return undefined
    }
}
