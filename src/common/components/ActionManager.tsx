/** """动作列表支持排序、编辑与删除，表单仅在打开时加载。""" */
import { lazy, Suspense, useState } from 'react'
import { LuArrowDown, LuArrowUp, LuPencil, LuPlus, LuSlidersHorizontal, LuTrash2 } from 'react-icons/lu'
import { useLiveQuery } from 'dexie-react-hooks'
import { List, arrayMove } from 'baseui-sd/dnd-list'
import { Modal, ModalHeader, ModalBody } from 'baseui-sd/modal'
import { emit } from '@tauri-apps/api/event'
import { useTranslation } from 'react-i18next'
import { useTheme } from '../hooks/useTheme'
import { actionService } from '../services/action'
import type { Action } from '../services/db'
import { ActionIcon } from './ActionIcon'
import { Tool } from './translator/Controls'
import './translator/surface.css'
import './actions.css'

const Form = lazy(() => import('./ActionForm').then((m) => ({ default: m.ActionForm })))

/** Notify other windows after the transaction commits. */
function refresh() {
    void emit('refresh-actions', {}).catch(console.error)
}

/** Reorder the persistent list using a single transaction. */
async function reorder(actions: Action[], from: number, to: number) {
    if (from === to || to < 0 || to >= actions.length) return
    await actionService.bulkPut(arrayMove(actions, from, to).map((item, idx) => ({ ...item, idx })))
    refresh()
}

/** Protect built-in actions and confirm custom action deletion. */
async function remove(item: Action, prompt: string) {
    if (item.mode || item.id === undefined || !window.confirm(prompt)) return
    await actionService.delete(item.id)
    refresh()
}

interface RowProps {
    item: Action
    actions: Action[]
    index: number
    edit: (action: Action) => void
}

/** Present stable controls for mouse and keyboard users. */
function Row({ item, actions, index, edit }: RowProps) {
    const { t } = useTranslation()
    const prompt = t('Are you sure to delete sth?', [item.name])
    return (
        <div className='nt-action-row'>
            <div className='nt-action-icon'>
                <ActionIcon name={item.icon} size={19} />
            </div>
            <div className='nt-action-copy'>
                <strong>{item.mode ? t(item.name) : item.name}</strong>
                {item.mode && <small>{t('built-in')}</small>}
                <p>
                    {[item.provider, item.apiModel, item.commandPrompt || item.rolePrompt]
                        .filter(Boolean)
                        .join(' · ') || t('Created at') + ' ' + new Date(+item.createdAt).toLocaleDateString()}
                </p>
            </div>
            <div className='nt-tools'>
                <Tool title={t('Move up')} disabled={!index} onClick={() => reorder(actions, index, index - 1)}>
                    <LuArrowUp />
                </Tool>
                <Tool
                    title={t('Move down')}
                    disabled={index === actions.length - 1}
                    onClick={() => reorder(actions, index, index + 1)}
                >
                    <LuArrowDown />
                </Tool>
                <Tool title={t('Update')} onClick={() => edit(item)}>
                    <LuPencil />
                </Tool>
                {!item.mode && (
                    <Tool title={t('Delete')} onClick={() => remove(item, prompt)}>
                        <LuTrash2 />
                    </Tool>
                )}
            </div>
        </div>
    )
}

/** Mount the action editor only while a dialog is open. */
function Dialog({ item, close }: { item: Action | null; close: () => void }) {
    const { t } = useTranslation()
    return (
        <Modal isOpen onClose={close} closeable size='default' autoFocus role='dialog'>
            <ModalHeader>{t(item ? 'Update sth' : 'Create sth', [t('Action')])}</ModalHeader>
            <ModalBody>
                <Suspense fallback={null}>
                    <Form
                        action={item ?? undefined}
                        onSubmit={() => {
                            close()
                            refresh()
                        }}
                    />
                </Suspense>
            </ModalBody>
        </Modal>
    )
}

/** Display all actions in the same order as the translator toolbar. */
export function ActionManager() {
    const { t } = useTranslation()
    const { themeType } = useTheme()
    const actions = useLiveQuery(() => actionService.list(), [], [])
    const [item, edit] = useState<Action | null>()
    return (
        <main className='nt-surface nt-actions' data-theme={themeType}>
            <header data-tauri-drag-region>
                <LuSlidersHorizontal />
                <h1>{t('Action Manager')}</h1>
                <button className='nt-submit' onClick={() => edit(null)}>
                    <LuPlus />
                    {t('Create')}
                </button>
            </header>
            <div className='nt-action-list'>
                <List
                    items={actions.map((a, i) => (
                        <Row key={a.id} item={a} index={i} actions={actions} edit={edit} />
                    ))}
                    overrides={{ Item: { style: { backgroundColor: 'transparent', padding: '0px', border: 'none' } } }}
                    onChange={({ oldIndex, newIndex }) => reorder(actions, oldIndex, newIndex)}
                />
            </div>
            {item !== undefined && <Dialog item={item} close={() => edit(undefined)} />}
        </main>
    )
}
