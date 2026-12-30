import { tauriFetch } from './polyfills/tauri'
import { userscriptFetch } from './polyfills/userscript'
import { isUserscript } from './utils'

export function getUniversalFetch() {
    return isUserscript() ? userscriptFetch : tauriFetch
}
