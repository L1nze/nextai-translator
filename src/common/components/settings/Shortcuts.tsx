/** """在当前控件中录制全局快捷键，保存时由 Rust 检查冲突。""" */
import { useState, type KeyboardEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { LuKeyboard, LuX } from 'react-icons/lu'
import { Group, type Fields } from './Preferences'
import { Tool } from '../translator/Controls'

const shortcuts = [
    ['hotkey', 'Translate selection', 'hotkey-recorder'],
    ['displayWindowHotkey', 'Display window Hotkey', 'display-window-hotkey-recorder'],
    ['ocrHotkey', 'OCR Hotkey', 'ocr-hotkey-recorder'],
    ['quickTranslatorHotkey', 'Quick Translator Hotkey', 'quick-translator-hotkey-recorder'],
    ['writingHotkey', 'Writing Hotkey', 'writing-hotkey-recorder'],
] as const

/** Record physical keys consistently across input methods. */
export function shortcutText(event: KeyboardEvent) {
    if (['Meta', 'Shift', 'Alt', 'Control', 'Process', 'Unidentified'].includes(event.key)) return ''
    const key = event.code.replace(/^(Key|Digit)/, '') || event.key
    return [event.ctrlKey && 'Ctrl', event.altKey && 'Alt', event.shiftKey && 'Shift', event.metaKey && 'Super', key]
        .filter(Boolean)
        .join('+')
}

/** Capture one chord and support escape or clearing. */
function Recorder({
    label,
    value,
    change,
    testId,
}: {
    label: string
    value?: string
    change: (value: string) => void
    testId: string
}) {
    const { t } = useTranslation()
    const [record, setRecord] = useState(false)
    const key = (e: KeyboardEvent<HTMLButtonElement>) => {
        if (!record) return
        e.preventDefault()
        e.stopPropagation()
        if (e.key === 'Escape') return setRecord(false)
        const next = shortcutText(e)
        if (next) {
            change(next)
            setRecord(false)
        }
    }
    return (
        <div className='nt-setting'>
            <span>{label}</span>
            <div className='nt-keys'>
                <button
                    type='button'
                    data-testid={testId}
                    aria-label={label}
                    aria-pressed={record}
                    onBlur={() => setRecord(false)}
                    onClick={() => setRecord(true)}
                    onKeyDown={key}
                >
                    {record
                        ? t('Press keys…')
                        : value
                        ? value.split('+').map((k, i) => <kbd key={i}>{k}</kbd>)
                        : t('Click to record')}
                </button>
                {value && (
                    <Tool title={t('Clear shortcut')} onClick={() => change('')}>
                        <LuX />
                    </Tool>
                )}
            </div>
        </div>
    )
}

/** Keep native bindings unchanged until Save. */
export function Shortcuts({ values, patch }: Fields) {
    const { t } = useTranslation()
    return (
        <Group title={t('Shortcuts')} icon={<LuKeyboard />}>
            {shortcuts.map(([name, label, id]) => (
                <Recorder
                    key={name}
                    label={t(label)}
                    value={values[name]}
                    change={(value) => patch({ [name]: value })}
                    testId={id}
                />
            ))}
            <p>{t('Click a shortcut to record it. Press Esc to cancel.')}</p>
        </Group>
    )
}
