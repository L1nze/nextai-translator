import React, { useCallback, useEffect, useReducer, useRef, useState } from 'react'
import _ from 'underscore'
import { Tabs, Tab, StyledTabList, StyledTabPanel } from 'baseui-sd/tabs-motion'
import icon from '../assets/images/icon-large.png'
import toast from 'react-hot-toast'
import * as utils from '../utils'
import { Client as Styletron } from 'styletron-engine-atomic'
import { Provider as StyletronProvider } from 'styletron-react'
import { BaseProvider } from 'baseui-sd'
import { Input } from 'baseui-sd/input'
import { createForm } from './Form'
import { Button } from 'baseui-sd/button'
import { APIModel } from '../translate'
import { Select, Value, Option, Options } from 'baseui-sd/select'
import { Combobox } from 'baseui-sd/combobox'
import ChevronDown from 'baseui-sd/icon/chevron-down'
import { SpinnerIcon } from './SpinnerIcon'
import { Checkbox } from 'baseui-sd/checkbox'
import { supportedLanguages } from '../lang'
import { useRecordHotkeys } from 'react-hotkeys-hook'
import { createUseStyles } from 'react-jss'
import clsx from 'clsx'
import { ISettings, IThemedStyleProps } from '../types'
import { useTheme } from '../hooks/useTheme'
import { IoCloseCircle, IoRefreshSharp, IoSettingsOutline } from 'react-icons/io5'
import { useTranslation } from 'react-i18next'
import { useSettings } from '../hooks/useSettings'
import { IoIosSave } from 'react-icons/io'
import { useThemeType } from '../hooks/useThemeType'
import { GlobalSuspense } from './GlobalSuspense'
import { FREE_MT_PROVIDERS, Provider, engineIcons, getEngine } from '../engines'
import { IModel } from '../engines/interfaces'
import { BsKeyboard } from 'react-icons/bs'
import { Cell, Grid } from 'baseui-sd/layout-grid'
import Toaster from './Toaster'
import { CUSTOM_MODEL_ID } from '../constants'
import { filterModelOptions } from './model-option-filter'
import { WindowControls } from './WindowControls'

const langOptions: Value = supportedLanguages.reduce((acc, [id, label]) => {
    return [
        ...acc,
        {
            id,
            label,
        } as Option,
    ]
}, [] as Value)

interface ILanguageSelectorProps {
    value?: string
    onChange?: (value: string) => void
    onBlur?: () => void
}

const linkStyle = {
    color: 'inherit',
    opacity: 0.8,
    cursor: 'pointer',
    outline: 'none',
}

function LanguageSelector({ value, onChange, onBlur }: ILanguageSelectorProps) {
    return (
        <Select
            onBlur={onBlur}
            size='compact'
            clearable={false}
            options={langOptions}
            value={value ? [{ id: value }] : []}
            onChange={({ value }) => {
                const selected = value[0]
                onChange?.(selected?.id as string)
            }}
        />
    )
}

interface APIModelSelectorProps {
    currentProvider: Provider
    provider: Provider
    apiKey?: string
    value?: string
    onChange?: (value: string) => void
    onBlur?: () => void
}

interface APIModelOption {
    id: string
    label: string
    name: string
    description?: string
}

export function APIModelSelector({
    currentProvider,
    provider,
    apiKey,
    value,
    onChange,
    onBlur,
}: APIModelSelectorProps) {
    const { t } = useTranslation()
    const [isLoading, setIsLoading] = useState(false)
    const [options, setOptions] = useState<APIModelOption[]>([])
    const [errMsg, setErrMsg] = useState<string>()
    const [refreshFlag, refresh] = useReducer((x: number) => x + 1, 0)
    const { theme } = useTheme()

    useEffect(() => {
        setErrMsg('')
        setOptions([])
        if (provider !== currentProvider) {
            return
        }
        const engine = getEngine(provider)
        setIsLoading(true)
        ;(async () => {
            try {
                const models = await engine.listModels(apiKey)
                setOptions(
                    models.map((model: IModel) => ({
                        id: model.id,
                        // label lets the creatable machinery detect an exact
                        // match and skip the redundant "Custom" entry
                        label: model.id,
                        name: model.name,
                        description: model.description,
                    }))
                )
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
            } catch (e: any) {
                setErrMsg(e.message)
            } finally {
                setIsLoading(false)
            }
        })()
    }, [apiKey, currentProvider, provider, refreshFlag, t, theme.colors.contentPrimary, theme.colors.contentTertiary])

    // Once the user has touched the input, never auto-fill again: filling
    // the default back in the moment the field is cleared makes it
    // impossible to delete the last character while editing.
    const userEditedRef = useRef(false)
    useEffect(() => {
        userEditedRef.current = false
    }, [currentProvider, provider])

    // Filtering has to be driven by what the user typed, never by the committed
    // value. Deriving it from the value makes the option list change as a
    // *result* of picking an option, while baseui still holds the index into
    // the list that was on screen when the click happened - it then resolves
    // that stale index against the new list and both shows and commits a
    // different model than the one clicked.
    const [query, setQuery] = useState('')
    useEffect(() => {
        setQuery('')
    }, [currentProvider, provider])

    useEffect(() => {
        if (provider !== currentProvider || options.length === 0) {
            return
        }
        // Only fill in a default when nothing was ever set: the combobox
        // accepts free-typed model names, so an empty or unlisted value
        // during editing is legitimate and must not be overridden.
        if (value || userEditedRef.current) {
            return
        }
        const optionIDs = options.map((option) => option.id)
        const fallback = optionIDs.find((id) => id !== CUSTOM_MODEL_ID) ?? optionIDs[0]
        if (fallback) {
            onChange?.(fallback)
        }
    }, [currentProvider, onChange, options, provider, value])

    return (
        <div>
            <div
                style={{
                    display: 'flex',
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 4,
                }}
            >
                <div style={{ flexGrow: 1 }}>
                    <Combobox
                        size='compact'
                        value={value ?? ''}
                        onChange={(nextValue, option) => {
                            userEditedRef.current = true
                            // baseui passes the option only when one was picked
                            // from the listbox; a null option means the user
                            // typed, which is the only thing that may refilter.
                            if (!option) {
                                setQuery(String(nextValue ?? ''))
                            }
                            onChange?.(nextValue as APIModel)
                        }}
                        onBlur={onBlur}
                        options={filterModelOptions(options, query)}
                        mapOptionToString={(option: APIModelOption) => option.id}
                        mapOptionToNode={({ option }: { isSelected: boolean; option: APIModelOption }) => (
                            <div
                                style={{
                                    display: 'flex',
                                    flexDirection: 'column',
                                    gap: 3,
                                    paddingTop: 4,
                                    paddingBottom: 4,
                                }}
                            >
                                <div
                                    style={{
                                        fontSize: '14px',
                                        color: theme.colors.contentPrimary,
                                    }}
                                >
                                    {option.name}
                                </div>
                                {option.description && (
                                    <div
                                        style={{
                                            fontSize: '12px',
                                            color: theme.colors.contentTertiary,
                                        }}
                                    >
                                        {option.description}
                                    </div>
                                )}
                            </div>
                        )}
                        listBoxLabel={t('API Model')}
                        overrides={{
                            Input: {
                                props: {
                                    // A visible dropdown affordance; its click
                                    // bubbles to the combobox container, which
                                    // opens the listbox.
                                    endEnhancer: <ChevronDown size={20} />,
                                },
                            },
                            ListItem: {
                                style: {
                                    // The default list item height is fixed and
                                    // too small for the two-line model entries,
                                    // making rows overlap.
                                    height: 'auto',
                                    paddingTop: '6px',
                                    paddingBottom: '6px',
                                },
                                props: {
                                    // WebKit reports relatedTarget=null when a
                                    // non-focusable list item is clicked, so the
                                    // combobox mistakes the click for an outside
                                    // blur; the blur-save then races the option
                                    // click and reverts the picked value. Keep
                                    // focus in the input instead.
                                    onMouseDown: (event: React.MouseEvent) => {
                                        event.preventDefault()
                                    },
                                },
                            },
                        }}
                    />
                </div>
                {isLoading && <SpinnerIcon size={14} />}
                <Button
                    size='compact'
                    kind='secondary'
                    onClick={(e) => {
                        e.preventDefault()
                        e.stopPropagation()
                        refresh()
                    }}
                >
                    <IoRefreshSharp size={16} />
                </Button>
            </div>
            <div
                style={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 4,
                }}
            >
                {errMsg && (
                    <div
                        style={{
                            color: 'red',
                        }}
                    >
                        {errMsg}
                    </div>
                )}
            </div>
        </div>
    )
}

interface MyCheckboxProps {
    value?: boolean
    onChange?: (value: boolean) => void
    onBlur?: () => void
}

function MyCheckbox({ value, onChange, onBlur }: MyCheckboxProps) {
    return (
        <Checkbox
            checkmarkType='toggle_round'
            checked={value}
            onChange={(e) => {
                onChange?.(e.target.checked)
                onBlur?.()
            }}
        />
    )
}

interface RunAtStartupCheckboxProps {
    value?: boolean
    onChange?: (value: boolean) => void
    onBlur?: () => void
}

function RunAtStartupCheckbox({ value, onChange, onBlur }: RunAtStartupCheckboxProps) {
    return (
        <Checkbox
            checkmarkType='toggle_round'
            checked={value}
            onChange={(e) => {
                onChange?.(e.target.checked)
                onBlur?.()
            }}
        />
    )
}

const useStyles = createUseStyles({
    footer: (props: IThemedStyleProps) =>
        props.isDesktopApp
            ? {
                  zIndex: 999,
                  color: props.theme.colors.contentSecondary,
                  position: 'fixed',
                  width: '100%',
                  height: '42px',
                  cursor: 'pointer',
                  left: '0',
                  bottom: '0',
                  paddingLeft: '14px',
                  display: 'flex',
                  alignItems: 'center',
                  background: props.themeType === 'dark' ? 'rgba(31, 31, 31, 0.65)' : 'rgba(255, 255, 255, 0.65)',
                  backdropFilter: 'blur(20px)',
                  WebkitBackdropFilter: 'blur(20px)',
                  borderTop: `1px solid ${props.themeType === 'dark' ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)'}`,
                  transition: 'background 0.3s ease',
              }
            : {
                  color: props.theme.colors.contentSecondary,
                  position: 'absolute',
                  cursor: 'pointer',
                  bottom: '16px',
                  left: '6px',
                  lineHeight: '1',
              },
})

const useHotkeyRecorderStyles = createUseStyles({
    'hotkeyRecorder': (props: IThemedStyleProps) => ({
        position: 'relative',
        height: '34px',
        lineHeight: '34px',
        padding: '0 14px',
        borderRadius: '10px',
        width: '300px',
        cursor: 'pointer',
        border: '1px dashed transparent',
        backgroundColor: props.themeType === 'dark' ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.04)',
        color: props.theme.colors.primary,
        transition: 'all 0.2s ease',
    }),
    'clearHotkey': {
        position: 'absolute',
        top: '10px',
        right: '12px',
    },
    'caption': (props: IThemedStyleProps) => ({
        marginTop: '4px',
        fontSize: '11px',
        color: props.theme.colors.contentTertiary,
    }),
    'recording': {
        animation: '$recording 2s infinite',
    },
    '@keyframes recording': {
        '0%': {
            backgroundColor: 'transparent',
        },
        '50%': {
            backgroundColor: 'rgba(128,128,128,0.12)',
            borderColor: 'rgba(128,128,128,0.4)',
        },
        '100%': {
            backgroundColor: 'transparent',
        },
    },
})

interface IHotkeyRecorderProps {
    value?: string
    onChange?: (value: string) => void
    onBlur?: () => void
    testId?: string
}

function HotkeyRecorder({ value, onChange, onBlur, testId }: IHotkeyRecorderProps) {
    const { theme, themeType } = useTheme()

    const { t } = useTranslation()

    const styles = useHotkeyRecorderStyles({ themeType, theme })
    const [keys, { start, stop, isRecording }] = useRecordHotkeys()

    const [hotKeys, setHotKeys] = useState<string[]>([])
    useEffect(() => {
        if (value) {
            setHotKeys(
                value
                    .replace(/-/g, '+')
                    .split('+')
                    .map((k) => k.trim())
                    .filter(Boolean)
            )
        }
    }, [value])

    useEffect(() => {
        let keys_ = Array.from(keys)
        if (keys_ && keys_.length > 0) {
            keys_ = keys_.map((k) => (k.toLowerCase() === 'meta' ? 'CommandOrControl' : k))
            setHotKeys(keys_)
            onChange?.(keys_.join('+'))
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [keys])

    useEffect(() => {
        if (!isRecording) {
            onChange?.(hotKeys.join('+'))
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [hotKeys, isRecording])

    useEffect(() => {
        const stopRecording = () => {
            if (isRecording) {
                stop()
                onBlur?.()
            }
        }
        document.addEventListener('click', stopRecording)
        return () => {
            document.removeEventListener('click', stopRecording)
        }
    }, [isRecording, onBlur, stop])

    function clearHotkey() {
        onChange?.('')
        setHotKeys([])
    }

    return (
        <div>
            <div
                onClick={(e) => {
                    e.stopPropagation()
                    e.currentTarget.focus()
                    if (!isRecording) {
                        start()
                    } else {
                        stop()
                    }
                }}
                data-testid={testId}
                className={clsx(styles.hotkeyRecorder, {
                    [styles.recording]: isRecording,
                })}
            >
                {hotKeys.join(' + ')}
                {!isRecording && hotKeys.length > 0 ? (
                    <IoCloseCircle
                        className={styles.clearHotkey}
                        onClick={(e: React.MouseEvent<SVGElement>) => {
                            e.stopPropagation()
                            clearHotkey()
                        }}
                    />
                ) : null}
            </div>
            <div className={styles.caption}>
                {isRecording ? t('Please press the hotkey you want to set.') : t('Click above to set hotkeys.')}
            </div>
        </div>
    )
}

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

const { Form, FormItem, useForm } = createForm<ISettings>()

interface IInnerSettingsProps {
    showFooter?: boolean
    onSave?: (oldSettings: ISettings) => void
}

interface ISettingsProps extends IInnerSettingsProps {
    engine: Styletron
}

export function Settings({ engine, ...props }: ISettingsProps) {
    const { theme } = useTheme()
    return (
        <StyletronProvider value={engine}>
            <BaseProvider theme={theme}>
                <GlobalSuspense>
                    <InnerSettings {...props} />
                </GlobalSuspense>
            </BaseProvider>
        </StyletronProvider>
    )
}

// Credential / base-URL settings fields per provider, so the polishing &
// summarize card can configure a provider that differs from the global one.
// The field names bind to the same per-provider settings used by the global
// provider section, so a key entered here is the key used everywhere for
// that provider.
const PROVIDER_CREDENTIAL_FIELDS: Partial<
    Record<Provider, { keyField?: keyof ISettings; urlField?: keyof ISettings; pathField?: keyof ISettings }>
> = {
    DeepSeek: { keyField: 'deepSeekAPIKey' },
    Custom: { keyField: 'customAPIKey', urlField: 'customAPIURL', pathField: 'customAPIURLPath' },
}

function PolishingSummarizeProviderCard({ values, onBlur }: { values: ISettings; onBlur: () => void }) {
    const { t } = useTranslation()
    const { theme } = useTheme()
    const [testStatus, setTestStatus] = useState<'idle' | 'testing' | 'ok' | 'error'>('idle')
    const [testMessage, setTestMessage] = useState('')

    const provider = values.polishingSummarizeProvider
    const fields = provider ? PROVIDER_CREDENTIAL_FIELDS[provider] : undefined
    const isSameAsGlobal = provider === values.provider
    const apiKey = provider ? utils.getAPIKeyForProvider(provider, values) : undefined

    const handleTestModel = useCallback(async () => {
        if (!provider) {
            return
        }
        setTestStatus('testing')
        setTestMessage('')
        try {
            // Engines read credentials from persisted settings; save the
            // form first so the test runs against what is on screen.
            await utils.setSettings(values)
            const engine = getEngine(provider)
            let text = ''
            let error: string | undefined
            let settled = false
            const finished = new Promise<void>((resolve) => {
                void engine
                    .sendMessage({
                        rolePrompt: '',
                        commandPrompt: 'Reply with exactly: OK',
                        modelOverride: values.polishingSummarizeAPIModel || undefined,
                        onMessage: async (message) => {
                            text += message.content
                        },
                        onError: (err) => {
                            error = err
                        },
                        onFinished: () => {
                            settled = true
                            resolve()
                        },
                        signal: new AbortController().signal,
                    })
                    .catch((e) => {
                        error = e instanceof Error ? e.message : String(e)
                        settled = true
                        resolve()
                    })
            })
            const timeout = new Promise<'timeout'>((resolve) => {
                setTimeout(() => resolve('timeout'), 30000)
            })
            const outcome = await Promise.race([finished.then(() => 'done' as const), timeout])
            if (outcome === 'timeout' && !settled) {
                setTestStatus('error')
                setTestMessage(t('Request timed out after 30 seconds.'))
                return
            }
            if (error) {
                setTestStatus('error')
                setTestMessage(error)
                return
            }
            if (!text.trim()) {
                setTestStatus('error')
                setTestMessage(t('The model returned no content.'))
                return
            }
            setTestStatus('ok')
            setTestMessage(`${t('Model is available')}: ${text.trim().slice(0, 60)}`)
        } catch (e) {
            setTestStatus('error')
            setTestMessage(e instanceof Error ? e.message : String(e))
        }
    }, [provider, t, values])

    return (
        <div
            style={{
                border: `1px solid ${theme.colors.borderOpaque}`,
                borderRadius: '10px',
                padding: '16px',
                marginBottom: '16px',
                backgroundColor: theme.colors.backgroundSecondary,
            }}
        >
            <div
                style={{
                    fontSize: '14px',
                    fontWeight: 600,
                    marginBottom: '12px',
                    color: theme.colors.contentPrimary,
                }}
            >
                {t('Polishing & Summarize Providers')}
            </div>
            <div
                style={{
                    fontSize: '12px',
                    marginBottom: '12px',
                    color: theme.colors.contentSecondary,
                }}
            >
                {t(
                    'Keep polishing and summarizing on their own LLM providers, independent of the translation provider above.'
                )}
            </div>
            <FormItem name='polishingSummarizeThinkingEnabled' label={t('Enable Thinking')}>
                <MyCheckbox onBlur={onBlur} />
            </FormItem>
            <FormItem
                name='polishingSummarizeUseSeparateProvider'
                label={t('Use a separate provider for polishing & summarizing')}
            >
                <MyCheckbox onBlur={onBlur} />
            </FormItem>
            <div
                style={{
                    display: values.polishingSummarizeUseSeparateProvider ? 'block' : 'none',
                }}
            >
                <FormItem
                    name='polishingSummarizeProvider'
                    label={t('Polishing & Summarize Provider')}
                    required={values.polishingSummarizeUseSeparateProvider}
                >
                    <ProviderSelector excludeFreeMT />
                </FormItem>
                {provider && isSameAsGlobal && (
                    <div
                        style={{
                            fontSize: '12px',
                            marginBottom: '12px',
                            color: theme.colors.contentSecondary,
                        }}
                    >
                        {t('Credentials for this provider are configured in the section above.')}
                    </div>
                )}
                {provider && !isSameAsGlobal && fields && (
                    <>
                        {fields.urlField && (
                            <FormItem name={fields.urlField} label={t('API URL')}>
                                <Input size='compact' onBlur={onBlur} />
                            </FormItem>
                        )}
                        {fields.pathField && (
                            <FormItem name={fields.pathField} label={t('API URL Path')}>
                                <Input size='compact' onBlur={onBlur} />
                            </FormItem>
                        )}
                        {fields.keyField && (
                            <FormItem name={fields.keyField} label={t('API Key')}>
                                <Input type='password' size='compact' onBlur={onBlur} />
                            </FormItem>
                        )}
                    </>
                )}
                <FormItem
                    name='polishingSummarizeAPIModel'
                    label={t('API Model')}
                    caption={t('Leave blank to use the default model of the selected provider.')}
                >
                    <APIModelSelector
                        provider={provider ?? values.provider}
                        currentProvider={provider ?? values.provider}
                        apiKey={apiKey}
                        onBlur={onBlur}
                    />
                </FormItem>
                <div
                    style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 10,
                    }}
                >
                    <Button
                        size='compact'
                        kind='secondary'
                        isLoading={testStatus === 'testing'}
                        onClick={handleTestModel}
                    >
                        {t('Test Model')}
                    </Button>
                    {testStatus === 'ok' && (
                        <span style={{ fontSize: '13px', color: theme.colors.positive }}>{testMessage}</span>
                    )}
                    {testStatus === 'error' && (
                        <span style={{ fontSize: '13px', color: theme.colors.negative }}>{testMessage}</span>
                    )}
                </div>
            </div>
        </div>
    )
}

export function InnerSettings({ onSave, showFooter = false }: IInnerSettingsProps) {
    const isTauri = utils.isTauri()
    const trackTauriEvent = useCallback(
        async (eventName: string, payload?: Record<string, string | number>) => {
            if (!isTauri) {
                return
            }
            try {
                const { trackEvent } = await import('../track')
                await trackEvent(eventName, payload)
            } catch (error) {
                console.error(`Failed to track event ${eventName}`, error)
            }
        },
        [isTauri]
    )

    useEffect(() => {
        void trackTauriEvent('screen_view', { name: 'Settings' })
    }, [trackTauriEvent])

    const { theme, themeType } = useTheme()

    const { refreshThemeType } = useThemeType()

    const { t } = useTranslation()

    const [loading, setLoading] = useState(false)
    const { settings, setSettings } = useSettings()
    const [values, setValues] = useState<ISettings>(settings)
    const [prevValues, setPrevValues] = useState<ISettings>(values)

    const valuesRef = useRef(values)
    useEffect(() => {
        valuesRef.current = values
    }, [values])
    const prevValuesRef = useRef(prevValues)
    useEffect(() => {
        prevValuesRef.current = prevValues
    }, [prevValues])

    const [form] = useForm()

    useEffect(() => {
        form.setFieldsValue(values)
    }, [form, values])

    useEffect(() => {
        if (settings) {
            ;(async () => {
                if (isTauri) {
                    const { isEnabled: autostartIsEnabled } = await import('@tauri-apps/plugin-autostart')
                    settings.runAtStartup = await autostartIsEnabled()
                }
                // A settings refresh (SWR revalidates at arbitrary moments)
                // must never clobber unsaved in-progress edits: overwriting
                // `values` here resets the whole form, which reverted a model
                // picked in the combobox back to its stored value.
                if (!_.isEqual(valuesRef.current, prevValuesRef.current)) {
                    return
                }
                setValues(settings)
                setPrevValues(settings)
            })()
        }
    }, [isTauri, settings])

    const onChange = useCallback((_changes: Partial<ISettings>, values_: ISettings) => {
        setValues(values_)
    }, [])

    const onSubmit = useCallback(
        async (data: ISettings) => {
            setLoading(true)
            const oldSettings = await utils.getSettings()
            if (isTauri) {
                try {
                    const {
                        enable: autostartEnable,
                        disable: autostartDisable,
                        isEnabled: autostartIsEnabled,
                    } = await import('@tauri-apps/plugin-autostart')
                    if (data.runAtStartup) {
                        await autostartEnable()
                    } else {
                        await autostartDisable()
                    }
                    data.runAtStartup = await autostartIsEnabled()
                } catch (e) {
                    console.log('err', e)
                }
            }
            const nextSettings = { ...oldSettings, ...data }
            await utils.setSettings(nextSettings)

            if (nextSettings.themeType) {
                refreshThemeType()
            }

            void trackTauriEvent('save_settings')

            toast(t('Saved'), {
                icon: '👍',
                duration: 3000,
            })
            setLoading(false)
            setValues(nextSettings)
            setPrevValues(nextSettings)
            setSettings(nextSettings)
            onSave?.(oldSettings)
        },
        [isTauri, onSave, setSettings, refreshThemeType, t, trackTauriEvent]
    )

    const onBlur = useCallback(async () => {
        if (!_.isEqual(values, prevValues)) {
            await utils.setSettings(values)
            setPrevValues(values)
        }
    }, [prevValues, values])

    const isDesktopApp = utils.isDesktopApp()

    const styles = useStyles({ theme, themeType, isDesktopApp })

    const [isScrolledToBottom, setIsScrolledToBottom] = useState(false)

    useEffect(() => {
        if (!showFooter) {
            return undefined
        }
        const isOnBottom = () => {
            const scrollTop = document.documentElement.scrollTop

            const windowHeight = window.innerHeight

            const documentHeight = document.documentElement.scrollHeight

            return scrollTop + windowHeight >= documentHeight
        }

        setIsScrolledToBottom(isOnBottom())

        const onScroll = () => {
            setIsScrolledToBottom(isOnBottom())
        }

        window.addEventListener('scroll', onScroll)
        window.addEventListener('resize', onScroll)
        const observer = new MutationObserver(onScroll)
        observer.observe(document.body, {
            childList: true,
            subtree: true,
        })
        return () => {
            window.removeEventListener('scroll', onScroll)
            window.removeEventListener('resize', onScroll)
            observer.disconnect()
        }
    }, [showFooter])

    const [activeTab, setActiveTab] = useState('general')

    const [isScrolled, setIsScrolled] = useState(window.scrollY > 0)

    useEffect(() => {
        const onScroll = () => {
            setIsScrolled(window.scrollY > 0)
        }
        window.addEventListener('scroll', onScroll)
        return () => {
            window.removeEventListener('scroll', onScroll)
        }
    }, [])

    const tabsOverrides = {
        Root: {
            style: {
                width: '100%',
                minWidth: 0,
            },
        },
        TabList: {
            style: () => ({}),
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            component: function TabsListOverride(props: any) {
                return <StyledTabList {...props} />
            },
        },
        // The sliding underline and full-width border fight with the pill
        // style below; the nav's own border separates header from content.
        TabHighlight: {
            style: {
                display: 'none',
            },
        },
        TabBorder: {
            style: {
                display: 'none',
            },
        },
    }

    const tabOverrides = {
        TabPanel: {
            style: {
                padding: '0px',
            },
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            component: function TabsListOverride(props: any) {
                return (
                    <Grid>
                        <Cell span={[1, 2, 3]}>
                            <StyledTabPanel {...props} />
                        </Cell>
                    </Grid>
                )
            },
        },
        Tab: {
            style: ({ $active }: { $active?: boolean }) => ({
                'color': $active
                    ? '#ffffff'
                    : themeType === 'dark'
                    ? 'rgba(203, 213, 225, 0.92)'
                    : 'rgba(51, 65, 85, 0.85)',
                'background': $active ? (themeType === 'dark' ? '#3b82f6' : '#2563eb') : 'transparent',
                'borderRadius': '8px',
                'fontWeight': $active ? 600 : 400,
                'height': '38px',
                'padding': '0 16px',
                'boxSizing': 'border-box',
                'transition': 'background 0.15s ease, color 0.15s ease',
                ':hover': {
                    background: $active
                        ? themeType === 'dark'
                            ? '#3b82f6'
                            : '#2563eb'
                        : themeType === 'dark'
                        ? 'rgba(255, 255, 255, 0.08)'
                        : 'rgba(15, 23, 42, 0.06)',
                },
            }),
        },
    }

    console.debug('render settings')

    return (
        <div
            style={{
                paddingTop: utils.isBrowserExtensionOptions() ? undefined : '76px',
                paddingBottom: utils.isBrowserExtensionOptions() ? undefined : '32px',
                background: isDesktopApp ? 'transparent' : theme.colors.backgroundPrimary,
                minWidth: isDesktopApp ? 450 : 400,
                maxHeight: utils.isUserscript() ? 'calc(100vh - 32px)' : undefined,
                overflow: utils.isUserscript() ? 'auto' : undefined,
            }}
            data-testid='settings-container'
        >
            <nav
                style={{
                    position: utils.isBrowserExtensionOptions() ? 'sticky' : 'fixed',
                    left: 0,
                    top: 0,
                    zIndex: 999,
                    width: '100%',
                    display: 'flex',
                    flexDirection: 'column',
                    // Neutral surface so the app logo and the blue active
                    // tab carry the color; the old blue-tinted gradient
                    // drowned both out on dark mode.
                    background: themeType === 'dark' ? 'rgba(15, 23, 42, 0.97)' : '#f8fafc',
                    borderBottom: `1px solid ${theme.colors.borderOpaque}`,
                    boxSizing: 'border-box',
                    boxShadow: isScrolled ? theme.lighting.shadow600 : undefined,
                }}
                data-tauri-drag-region
            >
                <WindowControls />
                <div
                    style={{
                        display: 'flex',
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 12,
                        // The standalone settings window reserves room for
                        // the window controls overlaying the top-right
                        // corner.
                        padding: showFooter ? '10px 134px 10px 20px' : '10px 20px',
                    }}
                >
                    <img width='26' height='26' src={utils.getAssetUrl(icon)} alt='logo' style={{ flexShrink: 0 }} />
                    <Tabs
                        overrides={tabsOverrides}
                        activeKey={activeTab}
                        onChange={({ activeKey }) => {
                            setActiveTab(activeKey as string)
                        }}
                        renderAll
                    >
                        <Tab
                            title={t('General')}
                            key='general'
                            artwork={() => {
                                return <IoSettingsOutline size={14} />
                            }}
                            overrides={tabOverrides}
                        />
                        <Tab
                            title={t('Shortcuts')}
                            key='shortcuts'
                            artwork={() => {
                                return <BsKeyboard size={14} />
                            }}
                            overrides={{
                                ...tabOverrides,
                                Tab: {
                                    ...tabOverrides.Tab,
                                    props: {
                                        'data-testid': 'shortcuts',
                                    },
                                },
                            }}
                        />
                    </Tabs>
                </div>
            </nav>
            <Form
                autoComplete='off'
                autoCapitalize='off'
                form={form}
                style={{
                    padding: '20px 25px',
                    paddingBottom: utils.isBrowserExtensionOptions() ? 0 : undefined,
                }}
                onFinish={onSubmit}
                initialValues={values}
                onValuesChange={onChange}
            >
                <div>
                    <div
                        style={{
                            display: activeTab === 'general' ? 'block' : 'none',
                        }}
                    >
                        <FormItem name='provider' label={t('Default service provider')} required>
                            <ProviderSelector />
                        </FormItem>
                        <div
                            style={{
                                display: values.provider === 'Custom' ? 'block' : 'none',
                            }}
                        >
                            <FormItem
                                name='customAPIURL'
                                label={t('API URL')}
                                required={values.provider === 'Custom'}
                                caption={t(
                                    'The base URL of any OpenAI-compatible API endpoint, e.g. https://api.example.com/v1. Local services can use http://localhost:11434/v1.'
                                )}
                            >
                                <Input
                                    autoFocus
                                    size='compact'
                                    onBlur={onBlur}
                                    placeholder='https://api.example.com/v1'
                                />
                            </FormItem>
                            <FormItem
                                name='customAPIURLPath'
                                label={t('API URL Path')}
                                required={values.provider === 'Custom'}
                                caption={t(
                                    'The endpoint path appended to the API URL. Leave the default /v1/chat/completions unless your provider documents a different one.'
                                )}
                            >
                                <Input size='compact' onBlur={onBlur} />
                            </FormItem>
                            <FormItem
                                name='customAPIKey'
                                label={t('API Key')}
                                caption={t('Leave blank if your endpoint does not require authentication.')}
                            >
                                <Input type='password' size='compact' onBlur={onBlur} />
                            </FormItem>
                            <FormItem
                                name='customAPIModel'
                                label={t('API Model')}
                                required={values.provider === 'Custom'}
                            >
                                <APIModelSelector
                                    provider='Custom'
                                    currentProvider={values.provider}
                                    apiKey={values.customAPIKey}
                                    onBlur={onBlur}
                                />
                            </FormItem>
                        </div>
                        <div
                            style={{
                                display: values.provider === 'DeepSeek' ? 'block' : 'none',
                            }}
                        >
                            <FormItem
                                required={values.provider === 'DeepSeek'}
                                name='deepSeekAPIKey'
                                label='DeepSeek API Key'
                                caption={
                                    <div>
                                        {t('Go to the')}{' '}
                                        <a
                                            target='_blank'
                                            href='https://platform.deepseek.com/api_keys'
                                            rel='noreferrer'
                                            style={linkStyle}
                                        >
                                            DeepSeek Dashboard
                                        </a>{' '}
                                        {t('to get your API Key.')}
                                    </div>
                                }
                            >
                                <Input autoFocus type='password' size='compact' onBlur={onBlur} />
                            </FormItem>
                            <FormItem
                                name='deepSeekAPIModel'
                                label={t('API Model')}
                                required={values.provider === 'DeepSeek'}
                            >
                                <APIModelSelector
                                    provider='DeepSeek'
                                    currentProvider={values.provider}
                                    apiKey={values.deepSeekAPIKey}
                                    onBlur={onBlur}
                                />
                            </FormItem>
                        </div>
                        <PolishingSummarizeProviderCard values={values} onBlur={onBlur} />
                        <FormItem name='defaultTargetLanguage' label={t('Default target language')}>
                            <LanguageSelector onBlur={onBlur} />
                        </FormItem>
                        {isTauri && (
                            <FormItem name='runAtStartup' label={t('Run at startup')}>
                                <RunAtStartupCheckbox onBlur={onBlur} />
                            </FormItem>
                        )}
                    </div>
                    <div
                        style={{
                            display: activeTab === 'shortcuts' ? 'block' : 'none',
                        }}
                    >
                        <FormItem
                            name='hotkey'
                            label={t('Hotkey')}
                            caption={t('Translate the currently selected text with this hotkey.')}
                        >
                            <HotkeyRecorder onBlur={onBlur} testId='hotkey-recorder' />
                        </FormItem>
                        <FormItem name='displayWindowHotkey' label={t('Display window Hotkey')}>
                            <HotkeyRecorder onBlur={onBlur} testId='display-window-hotkey-recorder' />
                        </FormItem>
                        <FormItem
                            style={{
                                display: isDesktopApp ? 'block' : 'none',
                            }}
                            name='ocrHotkey'
                            label={t('OCR Hotkey')}
                        >
                            <HotkeyRecorder onBlur={onBlur} testId='ocr-hotkey-recorder' />
                        </FormItem>
                        <FormItem
                            style={{
                                display: isDesktopApp ? 'block' : 'none',
                            }}
                            name='quickTranslatorHotkey'
                            label={t('Quick Translator Hotkey')}
                            caption={t(
                                'Open a non-activating panel that auto-detects the word or sentence you are reading.'
                            )}
                        >
                            <HotkeyRecorder onBlur={onBlur} testId='quick-translator-hotkey-recorder' />
                        </FormItem>
                    </div>
                </div>
                <div
                    style={{
                        position: utils.isBrowserExtensionOptions() ? 'sticky' : 'fixed',
                        bottom: '7px',
                        right: '25px',
                        paddingBottom: utils.isBrowserExtensionOptions() ? '10px' : undefined,
                        display: 'flex',
                        alignItems: 'center',
                        flexDirection: 'row',
                        zIndex: 1000,
                        gap: 10,
                    }}
                >
                    <div
                        style={{
                            marginRight: 'auto',
                        }}
                    />
                    <Button isLoading={loading} size='mini' startEnhancer={<IoIosSave size={12} />}>
                        {t('Save')}
                    </Button>
                </div>
                <Toaster />
            </Form>
            {showFooter && (
                <div
                    className={styles.footer}
                    style={{
                        boxShadow: isScrolledToBottom ? undefined : theme.lighting.shadow700,
                    }}
                />
            )}
        </div>
    )
}
