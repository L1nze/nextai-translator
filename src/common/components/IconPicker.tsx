/** """自定义图标按需加载，搜索时只渲染可见行。""" */
import { useEffect, useState } from 'react'
import { FixedSizeGrid } from 'react-window'
import { LuSearch } from 'react-icons/lu'
import { useTranslation } from 'react-i18next'
import { ActionIcon } from './ActionIcon'
import { useTheme } from '../hooks/useTheme'

interface Props {
    value?: string
    onChange?: (name: string) => void
}

/** Render a bounded grid with a complete final row. */
function Symbols({ value, onChange }: Props) {
    const { t } = useTranslation()
    const [query, search] = useState('')
    const [names, setNames] = useState<string[]>([])
    useEffect(() => {
        void import('./md-icon-registry').then((m) => setNames(m.names))
    }, [])
    const term = query.trim().toLowerCase()
    const icons = term ? names.filter((name) => name.toLowerCase().includes(term)) : names
    const columns = 9
    const rows = Math.ceil(icons.length / columns)
    return (
        <div className='nt-symbols'>
            <label>
                <LuSearch />
                <input
                    autoFocus
                    value={query}
                    placeholder={t('Search Icon')}
                    onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                            e.preventDefault()
                            if (icons[0]) onChange?.(icons[0])
                        }
                    }}
                    onChange={(e) => search(e.target.value)}
                />
            </label>
            {rows ? (
                <FixedSizeGrid
                    key={term}
                    width={340}
                    height={Math.min(216, rows * 36)}
                    columnWidth={36}
                    rowHeight={36}
                    rowCount={rows}
                    columnCount={columns}
                >
                    {({ columnIndex, rowIndex, style }) => {
                        const icon = icons[rowIndex * columns + columnIndex]
                        if (!icon) return null
                        return (
                            <div style={style}>
                                <button
                                    type='button'
                                    aria-label={icon}
                                    title={icon}
                                    aria-pressed={value === icon}
                                    onClick={() => onChange?.(icon)}
                                >
                                    <ActionIcon name={icon} size={18} />
                                </button>
                            </div>
                        )
                    }}
                </FixedSizeGrid>
            ) : (
                <p>{names.length ? t('No matches') : '…'}</p>
            )}
        </div>
    )
}

/** Keep the selected icon visible while the grid is closed. */
export function IconPicker({ value, onChange }: Props) {
    const { t } = useTranslation()
    const { themeType } = useTheme()
    const [open, setOpen] = useState(false)
    useEffect(() => {
        if (!value) onChange?.('MdMusicVideo')
    }, [value, onChange])
    return (
        <div className='nt-icon-picker' data-theme={themeType}>
            <button type='button' aria-label={t('Icon')} aria-expanded={open} onClick={() => setOpen(!open)}>
                <ActionIcon name={value} size={19} />
            </button>
            {open && (
                <Symbols
                    value={value}
                    onChange={(name) => {
                        onChange?.(name)
                        setOpen(false)
                    }}
                />
            )}
        </div>
    )
}
