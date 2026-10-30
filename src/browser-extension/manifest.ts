/* eslint-disable camelcase */
import { version } from '../../package.json'

export function getManifest(browser: 'firefox' | 'chromium') {
    const manifest: chrome.runtime.Manifest = {
        manifest_version: 3,

        name: 'NextAI Translator',
        description: `NextAI-Translator is a browser extension for translation powered by free MT services and LLM endpoints.`,
        version: version,

        icons: {
            '16': 'icon.png',
            '32': 'icon.png',
            '48': 'icon.png',
            '128': 'icon.png',
        },

        options_ui: {
            page: 'src/browser-extension/options/index.html',
            open_in_tab: true,
        },

        action: {
            default_icon: 'icon.png',
            default_popup: 'src/browser-extension/popup/index.html',
        },

        content_scripts: [
            {
                matches: ['<all_urls>'],
                all_frames: true,
                match_about_blank: true,
                js: ['src/browser-extension/content_script/index.tsx'],
            },
        ],

        background: {
            service_worker: 'src/browser-extension/background/index.ts',
        },

        permissions: ['storage', 'contextMenus'],

        commands: {
            'open-popup': {
                suggested_key: {
                    default: 'Ctrl+Shift+Y',
                    mac: 'Command+Shift+Y',
                },
                description: 'Open the popup',
            },
        },

        host_permissions: [
            // Free machine-translation services
            'https://translate.googleapis.com/',
            'https://transmart.qq.com/',
            'https://*.volcengine.com/',
            'https://dict.cnki.net/',
            'https://api.mymemory.translated.net/',
            // LLM gateways kept in this build
            'https://api.deepseek.com/',
            // Language detection + word lookup
            'https://*.baidu.com/',
            'https://*.google.com/',
            'https://*.googleapis.com/',
            'https://*.microsoft.com/',
            'https://api-edge.cognitive.microsofttranslator.com/',
            'https://api.dictionaryapi.dev/',
        ],
    }

    if (browser === 'firefox') {
        manifest.browser_specific_settings = {
            gecko: {
                id: 'openaitranslator@gmail.com',
            },
        }
        manifest.background = {
            // eslint-disable-next-line @typescript-eslint/ban-ts-comment
            // @ts-ignore
            scripts: ['src/browser-extension/background/index.ts'],
        }
    }
    return manifest
}
