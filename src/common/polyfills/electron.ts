/** """Access settings through the Electron preload API.""" */
import { ISettingsStorage } from '../types'

declare global {
    interface Window {
        electronAPI?: {
            storeGets: ISettingsStorage['get']
            storeSets: ISettingsStorage['set']
        }
    }
}

/** Get the preload bridge. */
function getStore() {
    if (!window.electronAPI) throw new Error('Electron settings are unavailable')
    return window.electronAPI
}

export const electronStorage: ISettingsStorage = {
    /** Read the requested settings. */
    get(keys) {
        return getStore().storeGets(keys)
    },

    /** Skip unset fields when saving. */
    set(items) {
        const changes = Object.entries(items).filter(([, value]) => value !== undefined)
        return getStore().storeSets(Object.fromEntries(changes))
    },
}
