import { Theme } from 'baseui-sd/theme'
import { TranslateMode } from './translate'
import { TTSProvider } from './tts/types'
import { Provider } from './engines'
import { LangCode } from './lang'

export interface ISettingsStorage {
    get(keys: string[]): Promise<Partial<ISettings>>
    set(items: Partial<ISettings>): Promise<void>
}

export type BaseThemeType = 'light' | 'dark'
export type ThemeType = BaseThemeType | 'followTheSystem'

export interface IThemedStyleProps {
    theme: Theme
    themeType: BaseThemeType
    isDesktopApp?: boolean
    showLogo?: boolean
}

export type LanguageDetectionEngine = 'google' | 'baidu' | 'bing' | 'local'

export type ProxyProtocol = 'HTTP' | 'HTTPS'

export interface ISettings {
    automaticCheckForUpdates: boolean
    provider: Provider
    // One shared LLM interface for polishing AND summarizing, kept apart
    // from the global (translation) provider so a free-MT global provider
    // never breaks those LLM-only modes.
    polishingSummarizeUseSeparateProvider?: boolean
    polishingSummarizeProvider?: Provider
    polishingSummarizeAPIModel: string
    enableBackgroundBlur: boolean
    enableMica: boolean // deprecated, please use enableBackgroundBlur
    autoTranslate: boolean
    defaultTranslateMode: Exclude<TranslateMode, 'big-bang'> | 'nop'
    defaultTargetLanguage: string
    alwaysShowIcons: boolean
    hotkey?: string
    displayWindowHotkey?: string
    ocrHotkey?: string
    quickTranslatorHotkey?: string
    writingTargetLanguage: string
    writingHotkey?: string
    writingNewlineHotkey?: string
    themeType?: ThemeType
    i18n?: string
    tts?: {
        voices?: {
            lang: LangCode
            voice: string
        }[]
        provider?: TTSProvider
        volume?: number
        rate?: number
    }
    restorePreviousPosition?: boolean
    readSelectedWordsFromInputElementsText?: boolean
    runAtStartup?: boolean
    allowUsingClipboardWhenSelectedTextNotAvailable?: boolean
    autoCollect?: boolean
    hideTheIconInTheDock?: boolean
    languageDetectionEngine?: LanguageDetectionEngine
    autoHideWindowWhenOutOfFocus?: boolean
    proxy?: {
        enabled?: boolean
        protocol?: ProxyProtocol
        server?: string
        port?: string
        basicAuth?: {
            username?: string
            password?: string
        }
        noProxy?: string
    }
    polishingSummarizeThinkingEnabled: boolean
    customAPIURL: string
    customAPIURLPath: string
    customAPIKey: string
    customAPIModel: string
    deepSeekAPIKey: string
    deepSeekAPIModel: string
    fontSize: number
    uiFontSize: number
    iconSize: number
    useCompactLookup?: boolean
    showSelectionIcon?: boolean
}
