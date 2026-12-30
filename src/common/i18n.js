/** """中英文随界面加载，其他语言按需读取本地语言包。""" */
import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import LanguageDetector from 'i18next-browser-languagedetector'
import en from './i18n/locales/en/translation.json'
import zh from './i18n/locales/zh-Hans/translation.json'

const locales = {
    'zh-Hant': () => import('./i18n/locales/zh-Hant/translation.json'),
    'ja': () => import('./i18n/locales/ja/translation.json'),
    'ko': () => import('./i18n/locales/ko/translation.json'),
    'th': () => import('./i18n/locales/th/translation.json'),
    'tr': () => import('./i18n/locales/tr/translation.json'),
}

const bundled = {
    type: 'backend',
    /** Use the local chunk selected by i18next. */
    read(language, namespace, done) {
        if (!Object.prototype.hasOwnProperty.call(locales, language)) return done(null, {})
        locales[language]().then(
            (module) => done(null, module.default),
            (error) => done(error, false)
        )
    },
}

i18n.use(LanguageDetector)
    .use(bundled)
    .use(initReactI18next)
    .init({
        resources: { 'en': { translation: en }, 'zh-Hans': { translation: zh } },
        fallbackLng: 'en',
        supportedLngs: ['en', 'zh-Hans', ...Object.keys(locales)],
        partialBundledLanguages: true,
        interpolation: { escapeValue: false },
        detection: { caches: [] },
    })
export default i18n
