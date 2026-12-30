/** """顶部模式切换栏和更多动作菜单，按窗口宽度缩短标签。""" */
import { useTranslation } from 'react-i18next'
import {
    LuLanguages,
    LuWand2,
    LuAlignLeft,
    LuBarChart3,
    LuCode2,
    LuMoreHorizontal,
    LuSlidersHorizontal,
    LuCheck,
} from 'react-icons/lu'
import { ActionIcon } from '../ActionIcon'
import type { Action } from '../../services/db'
import { commands } from '@/tauri/bindings'
import { Tool, usePopover } from './Controls'

const icons = {
    'translate': LuLanguages,
    'polishing': LuWand2,
    'summarize': LuAlignLeft,
    'analyze': LuBarChart3,
    'explain-code': LuCode2,
    'big-bang': LuWand2,
}
interface ActionProps {
    actions: Action[]
    active?: Action
    choose: (action: Action) => void
}

/** Draw the folded-paper mark at title-bar size. */
export function Mark() {
    return (
        <svg width='30' height='30' viewBox='0 0 32 32' aria-hidden='true'>
            <defs>
                <linearGradient id='nt-logo' x2='.85' y2='1'>
                    <stop stopColor='#8c8cff' />
                    <stop offset='1' stopColor='#4945e0' />
                </linearGradient>
            </defs>
            <rect x='1' y='1' width='30' height='30' rx='9' fill='url(#nt-logo)' />
            <path fill='#b4bcff' d='m6 22 6-15 8 16-6-4z' />
            <path fill='#fff' d='m6 22 6-15 2.8 5.8-3.7 9.2zm11.2-2.5 4-10.5H26l-6 16z' />
            <path fill='#e4e8ff' d='m12 7 8 18 2.1-5.2L16.6 7z' />
        </svg>
    )
}

/** Use consistent stroke weights for the five built-in modes. */
function Mode({ action }: { action: Action }) {
    const { t } = useTranslation()
    const Icon = action.mode && icons[action.mode]
    const name = action.name === 'Explain Code' ? t('Code') : action.mode ? t(action.name) : action.name
    return (
        <>
            {Icon ? <Icon size={16} /> : <ActionIcon name={action.icon} size={16} />}
            <span>{name}</span>
        </>
    )
}

/** Show extra actions and the native action manager. */
function More({ actions, choose, active }: ActionProps) {
    const { t } = useTranslation()
    const { container, open, setOpen } = usePopover()
    return (
        <div ref={container} className='nt-pop'>
            <Tool title={t('More actions')} aria-expanded={open} onClick={() => setOpen(!open)}>
                <LuMoreHorizontal />
            </Tool>
            {open && (
                <div className='nt-menu nt-more'>
                    {actions.map((item) => (
                        <button
                            key={item.id}
                            type='button'
                            onClick={() => {
                                choose(item)
                                setOpen(false)
                            }}
                        >
                            <Mode action={item} />
                            {item.id === active?.id && <LuCheck />}
                        </button>
                    ))}
                    <button
                        type='button'
                        onClick={() => {
                            setOpen(false)
                            void commands.showActionManagerWindow()
                        }}
                    >
                        <LuSlidersHorizontal />
                        {t('Action Manager')}
                    </button>
                </div>
            )}
        </div>
    )
}

/** Keep the current action visible even if selected from overflow. */
export function ActionBar({ actions, active, choose }: ActionProps) {
    const { t } = useTranslation()
    const visible = actions.slice(0, 5)
    if (active && !visible.includes(active)) visible.splice(4, 1, active)
    return (
        <header className='nt-head' data-tauri-drag-region>
            <div className='nt-brand' data-tauri-drag-region>
                <Mark />
                <b>NextAI</b>
            </div>
            <nav aria-label={t('Action')} className='nt-tabs'>
                {visible.map((action) => (
                    <button
                        key={action.id}
                        type='button'
                        title={action.mode ? t(action.name) : action.name}
                        aria-pressed={active?.id === action.id}
                        onClick={() => choose(action)}
                    >
                        <Mode action={action} />
                    </button>
                ))}
            </nav>
            <More actions={actions.filter((item) => !visible.includes(item))} choose={choose} active={active} />
        </header>
    )
}
