/** """汇集引擎选择、导航、生词本、历史、置顶与设置操作。""" */
import { useTranslation } from 'react-i18next'
import {
    LuBookOpen,
    LuHistory,
    LuSettings,
    LuPin,
    LuChevronLeft,
    LuChevronRight,
    LuChevronDown,
    LuCheck,
} from 'react-icons/lu'
import { useSettings } from '../../hooks/useSettings'
import { usePinned } from '../../hooks/usePinned'
import { engineIcons, providerNames, type Provider } from '../../engines'
import { isUserscript, isTauri, setSettings } from '../../utils'
import { WebviewWindow } from '@tauri-apps/api/webviewWindow'
import { commands } from '@/tauri/bindings'
import { onSettingsSave } from '@/tauri/utils'
import toast from 'react-hot-toast/headless'
import { Tool, usePopover } from './Controls'
import type { Workspace } from './useWorkspace'

interface FooterProps {
    workspace: Workspace
    settings: (provider?: Provider) => void
    vocabulary: () => void
}

/** Persist a deliberate provider choice for subsequent requests. */
function ProviderPicker({ configure }: { configure: (provider?: Provider) => void }) {
    const { settings, setSettings: update } = useSettings()
    const { t } = useTranslation()
    const { container, open, setOpen } = usePopover()
    const choose = async (provider: Provider) => {
        setOpen(false)
        if (
            (provider === 'Custom' && !settings.customAPIURL) ||
            (provider === 'DeepSeek' && !settings.deepSeekAPIKey)
        ) {
            configure(provider)
            return
        }
        try {
            await setSettings({ provider })
            update({ ...settings, provider })
            onSettingsSave()
        } catch (e) {
            toast(String(e))
        }
    }
    const Icon = engineIcons[settings.provider]
    return (
        <div ref={container} className='nt-pop'>
            <button
                className='nt-provider'
                title={t('Default service provider')}
                aria-expanded={open}
                onClick={() => setOpen(!open)}
            >
                <Icon size={15} />
                <span>{t(providerNames[settings.provider])}</span>
                <LuChevronDown size={13} />
            </button>
            {open && <ProviderList active={settings.provider} select={choose} />}
        </div>
    )
}

/** Render the provider menu only while open. */
function ProviderList({ active, select }: { active: Provider; select: (provider: Provider) => void }) {
    const { t } = useTranslation()
    return (
        <div className='nt-menu nt-providers'>
            {(Object.keys(providerNames) as Provider[]).map((id) => {
                const Icon = engineIcons[id]
                return (
                    <button key={id} onClick={() => select(id)}>
                        <Icon size={15} />
                        {t(providerNames[id])}
                        {active === id && <LuCheck />}
                    </button>
                )
            })}
        </div>
    )
}

/** Keep navigation independent from editor scrolling. */
export function Footer({ workspace: w, settings, vocabulary }: FooterProps) {
    const { t } = useTranslation()
    const { pinned, setPinned } = usePinned()
    const nav = w.navigation
    const pin = async () => {
        await WebviewWindow.getCurrent().setAlwaysOnTop(!pinned)
        setPinned(() => !pinned)
    }
    return (
        <footer className='nt-foot'>
            <ProviderPicker configure={settings} />
            <div className='nt-tools'>
                {(nav.back || nav.forward) && (
                    <>
                        <Tool title={t('Back')} disabled={!nav.back} onClick={() => nav.move(-1)}>
                            <LuChevronLeft />
                        </Tool>
                        <Tool title={t('Forward')} disabled={!nav.forward} onClick={() => nav.move(1)}>
                            <LuChevronRight />
                        </Tool>
                    </>
                )}
                {!isUserscript() && (
                    <Tool title={t('vocabulary')} onClick={vocabulary}>
                        <LuBookOpen />
                        <span>{t('vocabulary')}</span>
                    </Tool>
                )}
                <Tool title={t('History')} onClick={() => commands.showHistoryWindow()}>
                    <LuHistory />
                    <span>{t('History')}</span>
                </Tool>
                <i />
                {isTauri() && (
                    <Tool title={t('Always on top')} aria-pressed={pinned} onClick={pin}>
                        <LuPin />
                    </Tool>
                )}
                <Tool title={t('Settings')} onClick={() => settings()}>
                    <LuSettings />
                </Tool>
            </div>
        </footer>
    )
}
