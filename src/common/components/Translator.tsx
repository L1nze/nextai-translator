/** """装配翻译主窗口，独立加载设置及生词本。""" */
import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { useAtom } from 'jotai'
import { showSettingsAtom } from '../store/setting'
import { useTheme } from '../hooks/useTheme'
import { useSettings } from '../hooks/useSettings'
import type { Provider } from '../engines'
import { isMacOS } from '../utils'
import { onSettingsSave } from '@/tauri/utils'
import { ActionBar } from './translator/ActionBar'
import { Languages } from './translator/Languages'
import { Editor } from './translator/Editor'
import { Result } from './translator/Result'
import { Footer } from './translator/Footer'
import { useWorkspace, type Selection, type Workspace } from './translator/useWorkspace'
import { useFocus } from './translator/useDesktop'
import Toaster from './Toaster'
import './translator/surface.css'
import './translator/workspace.css'

const Settings = lazy(() => import('./Settings').then((m) => ({ default: m.InnerSettings })))
const WordBook = lazy(() => import('./translator/WordBook'))

/** Present drafts and results without mounting inactive utility windows. */
function Workbench({
    w,
    hidden,
    configure,
}: {
    w: Workspace
    hidden: boolean
    configure: (provider?: Provider) => void
}) {
    const [book, setBook] = useState(false)
    const editor = useRef<HTMLTextAreaElement>(null)
    useFocus(editor, hidden || book)
    const insert = (text: string, highlights: string[]) => {
        w.setDraft((prev) => ({
            ...prev,
            text,
            highlights,
            selectedWord: '',
            actionId: w.actions.find((a) => a.mode === 'translate')?.id,
        }))
        w.reset()
        setBook(false)
    }
    return (
        <main className='nt-workspace' hidden={hidden}>
            <ActionBar
                actions={w.actions}
                active={w.active}
                choose={(action) => w.change({ actionId: action.id }, action)}
            />
            <Languages workspace={w} />
            <div className='nt-panels'>
                <Editor workspace={w} editor={editor} />
                <Result workspace={w} />
            </div>
            <Footer workspace={w} settings={configure} vocabulary={() => setBook(true)} />
            {book && (
                <Suspense fallback={null}>
                    <WordBook close={() => setBook(false)} insert={insert} />
                </Suspense>
            )}
        </main>
    )
}

/** Preserve the current view when toggling preferences. */
export function Translator({ selection }: { selection?: Selection }) {
    const { settings } = useSettings()
    const { themeType } = useTheme()
    const [showSettings, setShowSettings] = useAtom(showSettingsAtom)
    const [initialProvider, setInitialProvider] = useState<Provider>()
    const workspace = useWorkspace(settings, selection)
    useEffect(() => {
        if (settings.provider === 'Custom' && !settings.customAPIURL) setShowSettings(true)
    }, [settings.provider, settings.customAPIURL, setShowSettings])
    return (
        <div
            className='nt-surface'
            data-theme={themeType}
            lang={settings.i18n}
            data-blur={settings.enableBackgroundBlur}
            style={
                {
                    'fontSize': settings.uiFontSize,
                    'paddingTop': isMacOS ? 30 : 0,
                    '--nt-text': settings.fontSize + 'px',
                } as React.CSSProperties
            }
        >
            <Workbench
                w={workspace}
                hidden={showSettings}
                configure={(provider) => {
                    setInitialProvider(provider)
                    setShowSettings(true)
                }}
            />
            {showSettings && (
                <Suspense
                    fallback={
                        <div className='nt-loading'>
                            <i />
                            <i />
                            <i />
                        </div>
                    }
                >
                    <Settings
                        initialProvider={initialProvider}
                        onSave={onSettingsSave}
                        onBack={() => setShowSettings(false)}
                    />
                </Suspense>
            )}
            {!showSettings && <Toaster />}
        </div>
    )
}
