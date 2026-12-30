/** """保留自定义模型输入和实时搜索，刷新时使用当前表单配置。""" */
import { useEffect, useState, useRef } from 'react'
import { Combobox } from 'baseui-sd/combobox'
import { useTranslation } from 'react-i18next'
import { LuRefreshCw } from 'react-icons/lu'
import { getEngine, type Provider } from '../../engines'
import type { IModel } from '../../engines/interfaces'
import type { ISettings } from '../../types'
import { getAPIKeyForProvider } from '../../utils'
import { filterModelOptions } from '../model-option-filter'
import { Tool } from '../translator/Controls'

interface Props {
    provider: Provider
    settings: ISettings
    value: string
    onChange: (value: string) => void
    onBlur: () => void
}

/** Ignore a response if the user switches providers during loading. */
function useModels(props: Props) {
    const [options, setOptions] = useState<IModel[]>([])
    const [error, setError] = useState('')
    const [loading, setLoading] = useState(false)
    const [revision, setRevision] = useState(0)
    const { provider } = props
    const current = useRef(props)
    current.current = props
    useEffect(() => {
        let live = true
        const { settings } = current.current
        setLoading(true)
        setError('')
        setOptions([])
        const key = getAPIKeyForProvider(provider, settings)
        getEngine(provider, settings)
            .listModels(key)
            .then((models) => {
                if (live) setOptions(models)
            })
            .catch((e) => {
                if (live) setError(String(e))
            })
            .finally(() => {
                if (live) setLoading(false)
            })
        return () => {
            live = false
        }
    }, [provider, revision])
    return { options, error, loading, refresh: () => setRevision((n) => n + 1) }
}

/** Filter by typed text, never by the clicked option. */
export function ModelSelector(props: Props) {
    const { t } = useTranslation()
    const { options, error, loading, refresh } = useModels(props)
    const [query, setQuery] = useState('')
    const edited = useRef(false)
    useEffect(() => {
        if (!edited.current && !props.value && options.length && props.settings.provider === props.provider)
            props.onChange(options[0].id)
    }, [options, props])
    return (
        <div>
            <div className='nt-model'>
                <Combobox
                    size='compact'
                    listBoxLabel={t('API Model')}
                    value={props.value || ''}
                    onBlur={props.onBlur}
                    options={filterModelOptions(options, query)}
                    mapOptionToString={(o: IModel) => o.id}
                    mapOptionToNode={({ option }: { option: IModel }) => (
                        <span title={option.description}>{option.name || option.id}</span>
                    )}
                    onChange={(value, option) => {
                        edited.current = true
                        if (!option) setQuery(String(value ?? ''))
                        props.onChange(String(value ?? ''))
                    }}
                    overrides={{
                        ListItem: { props: { onMouseDown: (event: React.MouseEvent) => event.preventDefault() } },
                    }}
                />
                <Tool title={t('Refresh models')} onClick={refresh} disabled={loading}>
                    <LuRefreshCw className={loading ? 'nt-spin' : ''} />
                </Tool>
            </div>
            {error && <small role='alert'>{error}</small>}
        </div>
    )
}
