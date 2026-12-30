/** """动作表单的可选翻译引擎。""" */
import React from 'react'
import { useTranslation } from 'react-i18next'
import { Select, Options } from 'baseui-sd/select'
import { FREE_MT_PROVIDERS, engineIcons, type Provider } from '../../engines'

const addProviderIcons = (options: Options) => {
    if (!Array.isArray(options)) {
        return options
    }
    return options.map((item) => {
        if (typeof item.label !== 'string') {
            return item
        }
        const icon = engineIcons[item.id as Provider]
        if (!icon) {
            return item
        }
        const label = (
            <div
                style={{
                    display: 'flex',
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 8,
                }}
            >
                {React.createElement(icon, { size: 10 }, [])}
                {item.label}
            </div>
        )
        return {
            ...item,
            label,
        }
    })
}

interface IProviderSelectorProps {
    value?: Provider
    onChange?: (value: Provider) => void
    // Hides the free machine-translation services; used by selectors for
    // LLM-only features (polishing / summarizing).
    excludeFreeMT?: boolean
}

export function ProviderSelector({ value, onChange, excludeFreeMT }: IProviderSelectorProps) {
    const { t } = useTranslation()

    const options = [
        { label: `Google Translate (${t('Free')})`, id: 'GoogleTranslate' },
        { label: `Tencent Transmart (${t('Free')})`, id: 'Transmart' },
        { label: `Volcengine Translate (${t('Free')})`, id: 'Volcengine' },
        { label: `CNKI Translate (${t('Free')})`, id: 'CNKI' },
        { label: `MyMemory (${t('Free')})`, id: 'MyMemory' },
        { label: 'DeepSeek', id: 'DeepSeek' },
        { label: `${t('Custom')} (OpenAI Compatible)`, id: 'Custom' },
    ] as {
        label: string
        id: Provider
    }[]

    const visibleOptions = excludeFreeMT ? options.filter((option) => !FREE_MT_PROVIDERS.has(option.id)) : options

    return (
        <Select
            size='compact'
            searchable={false}
            clearable={false}
            value={
                value && [
                    {
                        id: value,
                    },
                ]
            }
            onChange={(params) => {
                onChange?.(params.value[0].id as Provider)
            }}
            options={addProviderIcons(visibleOptions)}
        />
    )
}
