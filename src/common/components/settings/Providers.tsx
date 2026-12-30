/** """配置翻译引擎和独立润色模型，共用凭据字段和连通性测试。""" */
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { LuCpu, LuSparkles } from 'react-icons/lu'
import { providerNames, FREE_MT_PROVIDERS, getEngine, type Provider } from '../../engines'
import type { ISettings } from '../../types'
import { Choice, Group, Toggle, type Fields } from './Preferences'
import { ModelSelector } from './ModelSelector'

/** Keep the same provider ids in settings and the action form. */
export function providerOptions(translate: (key: string) => string, llm = false) {
    return (Object.keys(providerNames) as Provider[])
        .filter((id) => !llm || !FREE_MT_PROVIDERS.has(id))
        .map((id) => [id, translate(providerNames[id]) + (FREE_MT_PROVIDERS.has(id) ? ' · ' + translate('Free') : '')])
}

/** Reuse the same endpoint and credentials for both model roles. */
function Credentials({ id, values, patch, blur }: Fields & { id: Provider }) {
    const { t } = useTranslation()
    const key = id === 'Custom' ? 'customAPIKey' : 'deepSeekAPIKey'
    return (
        <>
            {id === 'Custom' && (
                <>
                    <label className='nt-field'>
                        {t('API URL')}
                        <input
                            type='url'
                            required
                            value={values.customAPIURL ?? ''}
                            placeholder='https://api.example.com'
                            onBlur={blur}
                            onChange={(e) => patch({ customAPIURL: e.target.value })}
                        />
                    </label>
                    <label className='nt-field'>
                        {t('API URL Path')}
                        <input
                            value={values.customAPIURLPath ?? ''}
                            required
                            onBlur={blur}
                            onChange={(e) => patch({ customAPIURLPath: e.target.value })}
                        />
                    </label>
                </>
            )}
            <label className='nt-field'>
                {t('API Key')}
                <input
                    type='password'
                    autoComplete='off'
                    required={id === 'DeepSeek'}
                    value={values[key] ?? ''}
                    onChange={(e) => patch({ [key]: e.target.value })}
                    onBlur={blur}
                />
            </label>
            {id === 'DeepSeek' && (
                <a href='https://platform.deepseek.com/api_keys' target='_blank' rel='noreferrer'>
                    DeepSeek Dashboard ↗
                </a>
            )}
        </>
    )
}

/** Show the model editor only for active AI providers. */
function Model({ fields, id, secondary = false }: { fields: Fields; id: Provider; secondary?: boolean }) {
    const { t } = useTranslation()
    const { values, patch, blur } = fields
    const key = secondary ? 'polishingSummarizeAPIModel' : id === 'Custom' ? 'customAPIModel' : 'deepSeekAPIModel'
    if (FREE_MT_PROVIDERS.has(id)) return null
    return (
        <>
            {(!secondary || values.provider !== id) && <Credentials {...fields} id={id} />}
            <div className='nt-field'>
                {t('API Model')}
                <ModelSelector
                    key={id}
                    settings={values}
                    provider={id}
                    value={values[key]}
                    onChange={(name) => patch({ [key]: name })}
                    onBlur={blur}
                />
            </div>
            {secondary && <small>{t('Leave blank to use the default model of the selected provider.')}</small>}
            <TestModel id={id} model={values[key]} values={values} />
        </>
    )
}

/** Test the visible draft without saving credentials first. */
async function checkModel(id: Provider, model: string, values: ISettings) {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 30000)
    let content = '',
        failure = ''
    try {
        await getEngine(id, values).sendMessage({
            rolePrompt: '',
            commandPrompt: 'Reply with exactly: OK',
            modelOverride: model || undefined,
            signal: controller.signal,
            onMessage: async (m) => {
                content += m.content
            },
            onError: (error) => {
                failure = error
            },
            onFinished: () => undefined,
        })
        if (failure) throw new Error(failure)
        if (!content.trim()) throw new Error('The model returned no content.')
        return content.slice(0, 60)
    } catch (error) {
        if (controller.signal.aborted) throw new Error('Request timed out after 30 seconds.')
        throw error
    } finally {
        clearTimeout(timer)
    }
}

/** Display connection feedback next to the tested model. */
function TestModel({ id, model, values }: { id: Provider; model: string; values: ISettings }) {
    const { t } = useTranslation()
    const [testing, setTesting] = useState(false)
    const [status, setStatus] = useState('')
    const test = async () => {
        setTesting(true)
        setStatus('')
        try {
            setStatus(t('Model is available') + ' · ' + (await checkModel(id, model, values)))
        } catch (e) {
            setStatus(t(e instanceof Error ? e.message : String(e)))
        } finally {
            setTesting(false)
        }
    }
    return (
        <div className='nt-test'>
            <button type='button' disabled={testing} onClick={test}>
                {t('Test Model')}
                {testing ? '…' : ''}
            </button>
            <small role='status'>{status}</small>
        </div>
    )
}

/** Separate machine translation and optional AI settings. */
export function Providers(fields: Fields) {
    const { values, patch } = fields
    const { t } = useTranslation()
    const second = values.polishingSummarizeProvider
    return (
        <>
            <Group title={t('Translation service')} icon={<LuCpu />}>
                <Choice
                    label={t('Default service provider')}
                    value={values.provider}
                    options={providerOptions(t)}
                    change={(id) => patch({ provider: id as Provider })}
                />
                <Model fields={fields} id={values.provider} />
            </Group>
            <Group title={t('Polishing & Summarize Providers')} icon={<LuSparkles />}>
                <Toggle
                    label={t('Enable Thinking')}
                    checked={values.polishingSummarizeThinkingEnabled}
                    change={(value) => patch({ polishingSummarizeThinkingEnabled: value })}
                />
                <Toggle
                    label={t('Use a separate provider for polishing & summarizing')}
                    checked={values.polishingSummarizeUseSeparateProvider}
                    change={(value) => patch({ polishingSummarizeUseSeparateProvider: value })}
                />
                {values.polishingSummarizeUseSeparateProvider && (
                    <>
                        <Choice
                            label={t('Provider')}
                            value={second}
                            options={[['', t('Choose a provider')], ...providerOptions(t, true)]}
                            change={(id) =>
                                patch({ polishingSummarizeProvider: id as Provider, polishingSummarizeAPIModel: '' })
                            }
                        />
                        {second && <Model fields={fields} id={second} secondary />}
                    </>
                )}
            </Group>
        </>
    )
}
