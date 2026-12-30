/** """设置页按常规、翻译服务与快捷键分区，保留跨页编辑草稿。""" */
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
    LuArrowLeft,
    LuArrowRightLeft,
    LuCheck,
    LuCpu,
    LuKeyboard,
    LuPalette,
    LuSlidersHorizontal,
} from 'react-icons/lu'
import { useTheme } from '../hooks/useTheme'
import type { Provider } from '../engines'
import { supportedLanguages } from '../lang'
import type { ThemeType } from '../types'
import { isTauri } from '../utils'
import { WindowControls } from './WindowControls'
import { Tool } from './translator/Controls'
import { Providers } from './settings/Providers'
import { Group, Choice, Toggle, usePreferences, type Fields } from './settings/Preferences'
import { Shortcuts } from './settings/Shortcuts'
import Toaster from './Toaster'
import './translator/surface.css'
import './settings/settings.css'

interface Props {
    showFooter?: boolean
    onSave?: () => void
    onBack?: () => void
    initialProvider?: Provider
}
const locales = [
    ['zh-Hans', '简体中文'],
    ['zh-Hant', '繁體中文'],
    ['en', 'English'],
    ['ja', '日本語'],
    ['ko', '한국어'],
    ['tr', 'Türkçe'],
    ['th', 'ไทย'],
]
const tabs = [
    ['general', 'General', LuSlidersHorizontal],
    ['providers', 'Translation service', LuCpu],
    ['shortcuts', 'Shortcuts', LuKeyboard],
] as const

/** Set appearance and text sizes without editing the config file. */
function Appearance({ values, patch }: Fields) {
    const { t } = useTranslation()
    return (
        <Group title={t('Appearance')} icon={<LuPalette />}>
            <Choice
                label={t('Theme')}
                value={values.themeType}
                change={(themeType) => patch({ themeType: themeType as ThemeType })}
                options={[
                    ['followTheSystem', t('Follow the System')],
                    ['light', t('Light')],
                    ['dark', t('Dark')],
                ]}
            />
            <Choice
                label={t('Interface language')}
                options={locales}
                value={values.i18n}
                change={(i18n) => patch({ i18n })}
            />
            <label className='nt-setting'>
                <span>{t('Font size')}</span>
                <div className='nt-font'>
                    <input
                        type='range'
                        min='12'
                        max='28'
                        value={values.fontSize}
                        onChange={(e) => patch({ fontSize: Number(e.target.value) })}
                    />
                    <output>{values.fontSize} px</output>
                </div>
            </label>
        </Group>
    )
}

/** Set language defaults and system startup behavior. */
function General(fields: Fields) {
    const { values, patch } = fields
    const { t } = useTranslation()
    return (
        <>
            <Group title={t('Languages')} icon={<LuArrowRightLeft />}>
                <Choice
                    label={t('Default target language')}
                    options={supportedLanguages}
                    value={values.defaultTargetLanguage}
                    change={(defaultTargetLanguage) => patch({ defaultTargetLanguage })}
                />
                <Choice
                    label={t('Writing target language')}
                    options={supportedLanguages}
                    value={values.writingTargetLanguage}
                    change={(writingTargetLanguage) => patch({ writingTargetLanguage })}
                />
            </Group>
            <Appearance {...fields} />
            {isTauri() && (
                <Group title={t('System')} icon={<LuSlidersHorizontal />}>
                    <Toggle
                        label={t('Run at startup')}
                        checked={values.runAtStartup}
                        change={(runAtStartup) => patch({ runAtStartup })}
                    />
                </Group>
            )}
        </>
    )
}

/** Use the same form for the standalone and embedded settings page. */
export function InnerSettings({ onBack, onSave, initialProvider }: Props) {
    const { t } = useTranslation()
    const { themeType } = useTheme()
    const [tab, setTab] = useState(initialProvider ? 'providers' : 'general')
    const fields = usePreferences(initialProvider, onSave)
    return (
        <div className='nt-surface nt-settings' data-theme={themeType} data-testid='settings-container'>
            <header data-tauri-drag-region>
                {onBack ? (
                    <Tool title={t('Go to Translator')} onClick={onBack}>
                        <LuArrowLeft />
                    </Tool>
                ) : (
                    <WindowControls />
                )}
                <h1 data-tauri-drag-region>{t('Settings')}</h1>
            </header>
            <nav>
                {tabs.map(([id, name, Icon]) => (
                    <button
                        key={id}
                        type='button'
                        data-testid={id}
                        aria-pressed={tab === id}
                        onClick={() => setTab(id)}
                    >
                        <Icon />
                        {t(name)}
                    </button>
                ))}
            </nav>
            <form
                onSubmit={(e) => {
                    e.preventDefault()
                    fields.submit()
                }}
            >
                <div className='nt-form-body' key={tab}>
                    {tab === 'general' ? (
                        <General {...fields} />
                    ) : tab === 'providers' ? (
                        <Providers {...fields} />
                    ) : (
                        <Shortcuts {...fields} />
                    )}
                </div>
                <footer>
                    {onBack && (
                        <button type='button' onClick={onBack}>
                            {t('Go back')}
                        </button>
                    )}
                    <button type='submit' className='nt-submit' disabled={fields.loading}>
                        <LuCheck size={16} />
                        {t('Save')}
                    </button>
                </footer>
            </form>
            <Toaster />
        </div>
    )
}
