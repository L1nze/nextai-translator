/** """主题和业务设置复用同一份 SWR 快照。""" */
import { useSettings } from './useSettings'

/** Read the preferred theme without a second settings request. */
export function useThemeType() {
    const { settings } = useSettings()
    return { themeType: settings.themeType ?? 'light' }
}
