import { RiTranslate2 } from 'react-icons/ri'
import { FaBook, FaDatabase } from 'react-icons/fa'
import { GiVolcano } from 'react-icons/gi'
import { IconType } from 'react-icons'
import type { ISettings } from '../types'
import { IEngine } from './interfaces'
import { Custom } from './custom'
import { DeepSeek } from './deepseek'
import { GoogleTranslate } from './google-translate'
import { Transmart } from './transmart'
import { Volcengine } from './volcengine'
import { CNKI } from './cnki'
import { MyMemory } from './mymemory'
import { CustomIcon } from '@/common/components/icons/CustomIcon'
import { DeepSeekIcon } from '@/common/components/icons/DeepSeekIcon'
import { TransmartIcon } from '@/common/components/icons/TransmartIcon'

export type Provider = 'GoogleTranslate' | 'Transmart' | 'Volcengine' | 'CNKI' | 'MyMemory' | 'DeepSeek' | 'Custom'

// Fallback for stored data (settings, per-action overrides) that still points
// at a provider removed from this build; must stay a working free service.
export const FALLBACK_PROVIDER: Provider = 'Volcengine'

export const providerNames: Record<Provider, string> = {
    Volcengine: 'Volcengine',
    GoogleTranslate: 'Google Translate',
    Transmart: 'Transmart',
    CNKI: 'CNKI',
    MyMemory: 'MyMemory',
    DeepSeek: 'DeepSeek',
    Custom: 'Custom',
}

export const engineIcons: Record<Provider, IconType> = {
    GoogleTranslate: RiTranslate2,
    Transmart: TransmartIcon,
    Volcengine: GiVolcano,
    CNKI: FaBook,
    MyMemory: FaDatabase,
    DeepSeek: DeepSeekIcon,
    Custom: CustomIcon,
}

export const providerToEngine: Record<Provider, { new (settings?: ISettings): IEngine }> = {
    GoogleTranslate: GoogleTranslate,
    Transmart: Transmart,
    Volcengine: Volcengine,
    CNKI: CNKI,
    MyMemory: MyMemory,
    DeepSeek: DeepSeek,
    Custom: Custom,
}

// Accepts a raw string on purpose: persisted action overrides and old config
// files can carry provider ids that no longer exist, and crashing on them
// would take down every translation.
export function getEngine(provider: string, settings?: ISettings): IEngine {
    const key = Object.prototype.hasOwnProperty.call(providerToEngine, provider)
        ? (provider as Provider)
        : FALLBACK_PROVIDER
    return new providerToEngine[key](settings)
}

// Free machine-translation providers. They translate the raw `sourceText`
// directly and never participate in the LLM prompt pipeline, so summarizing
// / polishing / analysis actions must use a regular LLM provider instead.
export const FREE_MT_PROVIDERS = new Set<Provider>(['GoogleTranslate', 'Transmart', 'Volcengine', 'CNKI', 'MyMemory'])
