/** """带搜索和键盘导航的源语言、目标语言切换器。""" */
import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { LuArrowLeftRight, LuChevronDown, LuCheck, LuSearch, LuGlobe2 } from 'react-icons/lu'
import { useTranslation } from 'react-i18next'
import { sourceLanguages, targetLanguages, langMap, getLangConfig, type LangCode } from '../../lang'
import type { Workspace } from './useWorkspace'
import { Tool, usePopover } from './Controls'

interface LanguageProps {
    source?: boolean
    value?: LangCode
    disabled?: boolean
    select: (lang?: LangCode) => void
}
type Entry = [LangCode | undefined, string]

/** Match both endonyms, language codes and English names. */
export function languageOptions(source: boolean, auto: string, query: string) {
    const list: Entry[] = source ? [[undefined, auto], ...sourceLanguages] : targetLanguages
    const term = query.trim().toLowerCase()
    if (!term) return list
    return list.filter(([code, label]) => {
        const words = code ? [code, label, getLangConfig(code).nameEn] : [label]
        return words.join(' ').toLowerCase().includes(term)
    })
}

/** Search the list and accept a selection without losing keyboard focus. */
function Search({ source, select, value }: LanguageProps) {
    const { t } = useTranslation()
    const [query, setQuery] = useState('')
    const list = languageOptions(!!source, t('Detect language'), query)
    const [index, setIndex] = useState(() =>
        Math.max(
            0,
            list.findIndex(([code]) => code === value)
        )
    )
    const current = useRef<HTMLButtonElement>(null)
    useEffect(() => {
        current.current?.scrollIntoView({ block: 'nearest' })
    }, [index, query])
    const key = (event: KeyboardEvent) => {
        if (event.nativeEvent.isComposing) return
        if (event.key === 'Enter' && list[index]) select(list[index][0])
        else if (event.key === 'ArrowDown') setIndex((n) => Math.min(list.length - 1, n + 1))
        else if (event.key === 'ArrowUp') setIndex((n) => Math.max(0, n - 1))
        else return
        event.preventDefault()
    }
    return (
        <div className='nt-menu nt-language-menu'>
            <label>
                <LuSearch />
                <input
                    autoFocus
                    placeholder={t('Search languages')}
                    value={query}
                    onKeyDown={key}
                    onChange={(e) => {
                        setQuery(e.target.value)
                        setIndex(0)
                    }}
                />
            </label>
            <div role='listbox'>
                {list.map(([code, name], i) => (
                    <button
                        type='button'
                        key={code ?? 'auto'}
                        role='option'
                        aria-selected={code === value}
                        ref={i === index ? current : undefined}
                        data-current={i === index}
                        onClick={() => select(code)}
                    >
                        {name}
                        {code === value && <LuCheck />}
                    </button>
                ))}
                {!list.length && <p>{t('No matches')}</p>}
            </div>
        </div>
    )
}

/** Open the search control on demand. */
function Language(props: LanguageProps) {
    const { container, open, setOpen } = usePopover()
    const { t } = useTranslation()
    const label = props.value ? langMap.get(props.value) : t('Detect language')
    return (
        <div className='nt-pop nt-language' ref={container}>
            <button
                type='button'
                aria-expanded={open}
                disabled={props.disabled}
                title={label}
                onClick={() => setOpen(!open)}
            >
                {!props.value && <LuGlobe2 size={16} />}
                <span>{label}</span>
                <LuChevronDown size={15} />
            </button>
            {open && (
                <Search
                    {...props}
                    select={(lang) => {
                        props.select(lang)
                        setOpen(false)
                    }}
                />
            )}
        </div>
    )
}

/** Keep language controls aligned at narrow widths. */
export function Languages({ workspace: w }: { workspace: Workspace }) {
    const { t } = useTranslation()
    const mode = w.active?.mode
    return (
        <section className='nt-pair' aria-label={t('Languages')}>
            <Language
                source
                value={w.source}
                disabled={mode === 'explain-code'}
                select={(from) => w.change({ from })}
            />
            <Tool
                title={t('Exchange')}
                className='nt-swap'
                onClick={w.swap}
                disabled={mode === 'polishing' || mode === 'explain-code'}
            >
                <LuArrowLeftRight size={17} />
            </Tool>
            <Language value={w.target} disabled={mode === 'polishing'} select={(to) => w.change({ to })} />
        </section>
    )
}
