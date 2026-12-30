/** """Read and write Tauri settings and send HTTP requests with the configured proxy.""" */
import { Proxy, ProxyConfig, fetch } from '@tauri-apps/plugin-http'
import * as utils from '../utils'
import { ISettings, ISettingsStorage } from '../types'
import { commands } from '@/tauri/bindings'

export const tauriStorage: ISettingsStorage = {
    /** Read the requested keys from the native store. */
    async get(keys) {
        const result = await commands.getConfigContent()
        if (result.status === 'error') throw new Error(result.error)
        const settings = JSON.parse(result.data)
        return Object.fromEntries(keys.map((key) => [key, settings[key]]))
    },

    /** Let Rust serialize partial updates from all windows. */
    async set(items) {
        const result = await commands.saveConfig(JSON.stringify(items))
        if (result.status === 'error') throw new Error(result.error)
    },
}

export const getFetchProxy = (proxy?: ISettings['proxy'], ignoreEnabled?: boolean): Proxy | undefined => {
    const proxyConfig = getFetchProxyConfig(proxy, ignoreEnabled)
    if (!proxyConfig) {
        return undefined
    }
    return {
        all: proxyConfig,
        http: proxyConfig,
        https: proxyConfig,
    }
}

export const getFetchProxyConfig = (proxy?: ISettings['proxy'], ignoreEnabled?: boolean): ProxyConfig | undefined => {
    if (!proxy) {
        return undefined
    }
    if (!ignoreEnabled && !proxy.enabled) {
        return undefined
    }
    if (!proxy.protocol || !proxy.server || !proxy.port) {
        return undefined
    }
    const proxyURL = `${proxy.protocol?.toLowerCase()}://${proxy.server}:${proxy.port}`
    const proxyConfig: ProxyConfig = {
        url: proxyURL,
        noProxy: proxy.noProxy,
    }
    if (proxy.basicAuth?.username) {
        proxyConfig.basicAuth = {
            username: proxy.basicAuth?.username || '',
            password: proxy.basicAuth?.password || '',
        }
    }
    return proxyConfig
}

export const tauriFetch = async (input: RequestInfo, init?: RequestInit) => {
    const settings = await utils.getSettings()
    const fetchProxy = getFetchProxy(settings.proxy, false)
    const proxyInit = {
        ...init,
        proxy: fetchProxy,
    }
    return await fetch(input, proxyInit)
}
