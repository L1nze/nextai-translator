/** """控制设置草稿、局部变更保存与系统启动选项。""" */
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { LuChevronDown } from 'react-icons/lu'
import toast from 'react-hot-toast/headless'
import { useSettings } from '../../hooks/useSettings'
import type { ISettings } from '../../types'
import type { Provider } from '../../engines'
import { getSettings, isTauri, setSettings } from '../../utils'

export interface Fields {
    values: ISettings
    patch: (changes: Partial<ISettings>) => void
    blur: () => void
}

/** Save a minimal patch, keeping OS-level changes explicit. */
export function settingsPatch(previous: ISettings, next: ISettings, blur: boolean) {
    const entries = Object.entries(next).filter(([key, value]) => {
        if (blur && (key === 'runAtStartup' || /hotkey$/i.test(key))) return false
        return value !== undefined && value !== previous[key as keyof ISettings]
    })
    return Object.fromEntries(entries) as Partial<ISettings>
}

/** Read autostart once without mutating the SWR snapshot. */
function useDraft(initial?: Provider) {
    const { settings, setSettings: update } = useSettings()
    const [changes, patch] = useState<Partial<ISettings>>(initial ? { provider: initial } : {})
    const [startup, setStartup] = useState<boolean>()
    useEffect(() => {
        if (isTauri())
            void import('@tauri-apps/plugin-autostart')
                .then((m) => m.isEnabled())
                .then(setStartup)
                .catch(console.error)
    }, [])
    const baseline = { ...settings, runAtStartup: startup ?? settings.runAtStartup }
    const values = { ...baseline, ...changes }
    return {
        values,
        baseline,
        update,
        setStartup,
        reset: () => patch({}),
        patch: (update: Partial<ISettings>) => patch((old) => ({ ...old, ...update })),
    }
}

/** Keep blur writes ordered relative to explicit saves. */
export function usePreferences(initial: Provider | undefined, onSave?: () => void) {
    const { t } = useTranslation()
    const draft = useDraft(initial)
    const [loading, setLoading] = useState(false)
    const queue = useRef(Promise.resolve())
    const save = (blur: boolean) => {
        const changes = settingsPatch(draft.baseline, draft.values, blur)
        if (!blur) setLoading(true)
        queue.current = queue.current
            .then(async () => {
                if (Object.keys(changes).length) await setSettings(changes)
                if (blur) return
                if (isTauri() && changes.runAtStartup !== undefined) {
                    const startup = await import('@tauri-apps/plugin-autostart')
                    if (changes.runAtStartup) await startup.enable()
                    else await startup.disable()
                    draft.setStartup(await startup.isEnabled())
                }
                draft.update(await getSettings())
                draft.reset()
                onSave?.()
                toast(t('Saved'))
            })
            .catch((error) => {
                toast(String(error))
            })
            .finally(() => {
                if (!blur) setLoading(false)
            })
    }
    return { values: draft.values, patch: draft.patch, blur: () => save(true), submit: () => save(false), loading }
}

/** Align related controls in a single section. */
export function Group({ title, icon, children }: { title: string; icon: ReactNode; children: ReactNode }) {
    return (
        <section className='nt-group'>
            <h2>
                {icon}
                {title}
            </h2>
            {children}
        </section>
    )
}

/** Native select with a consistent arrow and keyboard support. */
export function Choice({
    label,
    value,
    options,
    change,
}: {
    label: string
    value?: string
    options: string[][]
    change: (id: string) => void
}) {
    return (
        <label className='nt-setting'>
            <span>{label}</span>
            <div className='nt-select'>
                <select aria-label={label} value={value ?? ''} onChange={(event) => change(event.target.value)}>
                    {options.map(([id, text]) => (
                        <option value={id} key={id}>
                            {text}
                        </option>
                    ))}
                </select>
                <LuChevronDown />
            </div>
        </label>
    )
}

/** Accessible toggle for boolean settings. */
export function Toggle({
    label,
    checked,
    change,
}: {
    label: string
    checked?: boolean
    change: (value: boolean) => void
}) {
    return (
        <label className='nt-setting'>
            <span>{label}</span>
            <input type='checkbox' role='switch' checked={!!checked} onChange={(e) => change(e.target.checked)} />
        </label>
    )
}
