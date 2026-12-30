/** """处理窗口焦点、快捷键输入和写作回填，界面状态交给翻译工作区。""" */
import { useEffect, useState } from 'react'
import { useSetAtom } from 'jotai'
import { listen } from '@tauri-apps/api/event'
import { WebviewWindow } from '@tauri-apps/api/webviewWindow'
import { Translator } from '../../common/components/Translator'
import { showSettingsAtom } from '../../common/store/setting'
import { writeTranslation } from '../writeTranslation'
import { useSettings } from '../../common/hooks/useSettings'
import { Window } from '../components/Window'
import { usePinned } from '../../common/hooks/usePinned'
import { useMemoWindow } from '../../common/hooks/useMemoWindow'
import { commands } from '../bindings'
import { usePendingInput } from '../usePendingInput'

/** Cancel delayed hides when the window regains focus. */
function useFocusPolicy(autoHide: boolean) {
    const { pinned } = usePinned()
    useEffect(() => {
        let timer: number | undefined
        const stop = WebviewWindow.getCurrent().onFocusChanged(({ payload: focused }) => {
            window.clearTimeout(timer)
            if (focused) return
            void commands.rememberActiveWindowCommand().catch(console.error)
            if (!pinned && autoHide) timer = window.setTimeout(() => commands.hideTranslatorWindow(), 50)
        })
        return () => {
            window.clearTimeout(timer)
            void stop.then((dispose) => dispose())
        }
    }, [autoHide, pinned])
}

/** Deliver repeated selections even when the text is identical. */
export function TranslatorWindow() {
    const [selection, setSelection] = useState<{ text: string }>()
    const configure = useSetAtom(showSettingsAtom)
    const { settings } = useSettings()
    useMemoWindow({ size: true, position: false, show: false })
    useFocusPolicy(!!settings.autoHideWindowWhenOutOfFocus)
    usePendingInput(false, (text) => {
        configure(false)
        setSelection({ text })
    })
    usePendingInput(true, (text) => writeTranslation(text, settings.writingTargetLanguage))
    useEffect(() => {
        const stop = listen('show-settings', () => configure(true))
        return () => {
            void stop.then((dispose) => dispose())
        }
    }, [configure])
    return (
        <Window isTranslatorWindow>
            <Translator selection={selection} />
        </Window>
    )
}
