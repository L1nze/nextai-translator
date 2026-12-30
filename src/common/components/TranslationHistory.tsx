/** """历史窗口使用延迟搜索和可视区域渲染，支持筛选、收藏、复制与恢复。""" */
import { memo, useEffect, useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useTranslation } from 'react-i18next'
import { LuSearch, LuHistory, LuStar, LuTrash2, LuRotateCcw, LuX, LuArrowRight } from 'react-icons/lu'
import { useSettings } from '../hooks/useSettings'
import { useTheme } from '../hooks/useTheme'
import { historyService } from '../services/history'
import { langMap } from '../lang'
import type { Action, HistoryItem } from '../services/db'
import { Tool, Copy } from './translator/Controls'
import './translator/surface.css'
import './history.css'

interface Props {
    actions: Action[]
    onRestore: (item: HistoryItem) => void
    onClose: () => void
}
interface Filter {
    search: string
    action: string
    favorites: boolean
}

/** Wait until typing pauses before scanning history. */
function useEntries({ search, action, favorites }: Filter) {
    const [query, setQuery] = useState('')
    useEffect(() => {
        const id = setTimeout(() => setQuery(search.trim()), 140)
        return () => clearTimeout(id)
    }, [search])
    return useLiveQuery(
        () =>
            historyService.list({
                search: query,
                favoritesOnly: favorites,
                actionId: action ? Number(action) : undefined,
                limit: 200,
            }),
        [query, action, favorites]
    )
}

/** Filter saved text and actions from one toolbar. */
function Filters({ actions, filter, update }: { actions: Action[]; filter: Filter; update: (filter: Filter) => void }) {
    const { t } = useTranslation()
    return (
        <div className='nt-filter'>
            <label className='nt-search'>
                <LuSearch size={16} />
                <input
                    autoFocus
                    value={filter.search}
                    placeholder={t('Search History')}
                    aria-label={t('Search History')}
                    onChange={(e) => update({ ...filter, search: e.target.value })}
                />
                {filter.search && (
                    <Tool title={t('Clear input')} onClick={() => update({ ...filter, search: '' })}>
                        <LuX />
                    </Tool>
                )}
            </label>
            <select
                value={filter.action}
                aria-label={t('Action')}
                onChange={(e) => update({ ...filter, action: e.target.value })}
            >
                <option value=''>{t('All Actions')}</option>
                {actions.map((a) => (
                    <option key={a.id} value={a.id}>
                        {a.mode ? t(a.name) : a.name}
                    </option>
                ))}
            </select>
            <Tool
                title={t('Favorites Only')}
                aria-pressed={filter.favorites}
                onClick={() => update({ ...filter, favorites: !filter.favorites })}
            >
                <LuStar fill={filter.favorites ? 'currentColor' : 'none'} />
                <span>{t('Favorites Only')}</span>
            </Tool>
        </div>
    )
}

/** Keep row actions separate from the restore button. */
function Actions({ item, restore }: { item: HistoryItem; restore: () => void }) {
    const { t } = useTranslation()
    const id = item.id
    if (id === undefined) return null
    return (
        <div className='nt-tools'>
            <Tool
                title={item.favorite ? t('Unfavorite') : t('Favorite')}
                onClick={() => historyService.updateFavorite(id, !item.favorite)}
            >
                <LuStar fill={item.favorite ? '#f7b747' : 'none'} color={item.favorite ? '#eaa127' : undefined} />
            </Tool>
            <Tool title={t('Restore')} onClick={restore}>
                <LuRotateCcw />
            </Tool>
            <Copy text={item.translatedText} />
            <Tool title={t('Delete')} onClick={() => historyService.delete(id)}>
                <LuTrash2 />
            </Tool>
        </div>
    )
}

/** Format each visible pair once, preserving selectable text. */
const Entry = memo(function Entry({
    item,
    onRestore,
    date,
}: {
    item: HistoryItem
    onRestore: Props['onRestore']
    date: Intl.DateTimeFormat
}) {
    const { t } = useTranslation()
    const restore = () => onRestore(item)
    return (
        <article>
            <div className='nt-meta'>
                <b>
                    {langMap.get(item.sourceLang)}
                    <LuArrowRight />
                    {langMap.get(item.targetLang)}
                </b>
                <span>{item.actionMode ? t(item.actionName || 'Translate') : item.actionName}</span>
                <time>{date.format(item.updatedAt)}</time>
                <Actions item={item} restore={restore} />
            </div>
            <div
                className='nt-record'
                role='button'
                tabIndex={0}
                onClick={() => {
                    if (!window.getSelection()?.toString()) restore()
                }}
                onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault()
                        restore()
                    }
                }}
            >
                <p dir='auto'>{item.text}</p>
                <p dir='auto'>{item.translatedText}</p>
            </div>
        </article>
    )
})

/** Keep the header and footer outside the scrolling results. */
export function TranslationHistory({ actions, onRestore, onClose }: Props) {
    const { t } = useTranslation()
    const {
        settings: { i18n },
    } = useSettings()
    const { themeType } = useTheme()
    const date = useMemo(() => new Intl.DateTimeFormat(i18n, { dateStyle: 'short', timeStyle: 'short' }), [i18n])
    const [filter, update] = useState<Filter>({ search: '', favorites: false, action: '' })
    const entries = useEntries(filter)
    const filtered = filter.search || filter.action || filter.favorites
    const clear = () => {
        if (window.confirm(t('Clear All History?'))) void historyService.clear()
    }
    return (
        <main className='nt-surface nt-history' data-theme={themeType}>
            <header data-tauri-drag-region>
                <LuHistory />
                <h1>{t('History')}</h1>
            </header>
            <Filters filter={filter} actions={actions} update={update} />
            <div className='nt-records'>
                {entries?.map((item) => <Entry key={item.id} item={item} onRestore={onRestore} date={date} />)}
                {entries?.length === 0 && (
                    <div className='nt-no-items'>
                        <LuHistory />
                        {filtered ? t('No history matches this search.') : t('No History Yet')}
                    </div>
                )}
            </div>
            <footer>
                <button type='button' disabled={!entries?.length} onClick={clear}>
                    <LuTrash2 />
                    {t('Clear History')}
                </button>
                <button type='button' onClick={onClose}>
                    {t('Close')}
                </button>
            </footer>
        </main>
    )
}
