/** """让主窗口和独立浮层同步界面语言。""" */
import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { useSettings } from './useSettings'

/** Change language only when the saved preference changes. */
export function useInterfaceLanguage() {
    const { settings } = useSettings()
    const { i18n } = useTranslation()
    const language = settings.i18n
    useEffect(() => {
        if (language && i18n.language !== language) void i18n.changeLanguage(language)
    }, [i18n, language])
}
