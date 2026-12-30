/** """回归测试语言搜索、输入法、取消、历史恢复和用户显式重试。""" */
import React from 'react'
import { act, Simulate } from 'react-dom/test-utils'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { useTranslationTask, targetFor, type Request } from '../../hooks/useTranslationTask'
import { historyView } from './useNavigation'
import { languageOptions, Languages } from './Languages'
import type { Workspace } from './useWorkspace'
import { shouldSubmit } from './Editor'
import { settingsPatch } from '../settings/Preferences'
import type { HistoryItem } from '../../services/db'
import type { ISettings } from '../../types'

const doubles = vi.hoisted(() => ({ detect: vi.fn(), run: vi.fn() }))
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (value: string) => value }) }))
vi.mock('../../services/translation', () => ({ runTranslation: doubles.run }))
vi.mock('../../lang', async (original) => ({
    ...(await original<typeof import('../../lang')>()),
    detectLang: doubles.detect,
}))

const settings = { provider: 'Volcengine', defaultTargetLanguage: 'zh-Hans' } as ISettings
const input: Request = {
    text: 'hello',
    action: { name: 'Translate', mode: 'translate', createdAt: '', updatedAt: '', idx: 0, id: 1 },
    selectedWord: '',
}
let host: HTMLDivElement
let root: Root
let task: ReturnType<typeof useTranslationTask>

/** Drive the actual translation hook via React. */
function TestTask() {
    task = useTranslationTask(settings)
    return <span>{task.output.view?.text}</span>
}

beforeEach(() => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
    host = document.createElement('div')
    document.body.append(host)
    root = createRoot(host)
    doubles.detect.mockReset().mockResolvedValue('en')
    doubles.run.mockReset().mockResolvedValue({ text: 'fresh', wordMode: false })
})
afterEach(() => {
    act(() => root.unmount())
    host.remove()
    vi.unstubAllGlobals()
})

it('does not dispatch stale language detection after a newer selection', async () => {
    let finish: (language: string) => void = () => undefined
    doubles.detect.mockImplementationOnce(
        () =>
            new Promise((resolve) => {
                finish = resolve
            })
    )
    act(() => root.render(<TestTask />))
    act(() => task.start(input))
    await act(async () => task.start({ ...input, text: 'new' }))
    await act(async () => finish('ja'))
    expect(doubles.run).toHaveBeenCalledTimes(1)
    expect(task.output.view?.input.text).toBe('new')
    expect(host.textContent).toBe('fresh')
})

it('restores saved output locally and ignores a late network callback', async () => {
    let finish: (value: { text: string; wordMode: boolean }) => void = () => undefined
    doubles.run.mockImplementationOnce(
        () =>
            new Promise((resolve) => {
                finish = resolve
            })
    )
    act(() => root.render(<TestTask />))
    await act(async () => task.start(input))
    const saved = historyView(
        { text: 'old', translatedText: 'restored', sourceLang: 'en', targetLang: 'ja' } as HistoryItem,
        [input.action]
    )
    act(() => task.restore(saved))
    await act(async () => finish({ text: 'late', wordMode: false }))
    expect(host.textContent).toBe('restored')
    expect(doubles.run).toHaveBeenCalledTimes(1)
    expect(doubles.run.mock.calls[0][0].signal.aborted).toBe(true)
})

it('respects an explicit target and keeps polishing in the source language', () => {
    expect(targetFor('zh-Hans', input, 'zh-Hans')).toBe('en')
    expect(targetFor('zh-Hans', { ...input, to: 'ja' }, 'zh-Hans')).toBe('ja')
    expect(targetFor('fr', { ...input, action: { ...input.action, mode: 'polishing' } }, 'en')).toBe('fr')
})

it('filters language names and accepts Enter even if scrollIntoView returns a promise', () => {
    const before = HTMLElement.prototype.scrollIntoView
    HTMLElement.prototype.scrollIntoView = vi.fn().mockResolvedValue(undefined)
    try {
        const change = vi.fn()
        const workspace = { target: 'zh-Hans', change } as unknown as Workspace
        act(() => root.render(<Languages workspace={workspace} />))
        act(() => host.querySelectorAll('button')[2].click())
        const field = host.querySelector('input')!
        act(() => {
            field.value = 'japan'
            Simulate.change(field)
        })
        expect(host.querySelectorAll('[role="option"]')).toHaveLength(1)
        act(() => Simulate.keyDown(field, { key: 'Enter' }))
        expect(change).toHaveBeenCalledWith({ to: 'ja' })
        expect(host.querySelector('input')).toBeNull()
    } finally {
        HTMLElement.prototype.scrollIntoView = before
    }
})

it('limits auto detection to source languages', () => {
    expect(languageOptions(true, 'Auto', 'Auto')[0]).toEqual([undefined, 'Auto'])
    expect(languageOptions(false, 'Auto', 'Auto')).toEqual([])
})

it('does not translate on Shift+Enter or during composition', () => {
    const key = (shiftKey: boolean, isComposing: boolean, keyCode = 13) =>
        shouldSubmit({
            key: 'Enter',
            shiftKey,
            nativeEvent: { isComposing, keyCode },
        } as React.KeyboardEvent<HTMLTextAreaElement>)
    expect(key(false, false)).toBe(true)
    expect(key(true, false)).toBe(false)
    expect(key(false, true)).toBe(false)
    expect(key(false, false, 229)).toBe(false)
})

it('does not apply system settings on blur', () => {
    const changed = { ...settings, hotkey: 'Ctrl+T', runAtStartup: true, customAPIModel: 'demo' }
    expect(settingsPatch(settings, changed, true)).toEqual({ customAPIModel: 'demo' })
    expect(settingsPatch(settings, changed, false)).toEqual({
        hotkey: 'Ctrl+T',
        runAtStartup: true,
        customAPIModel: 'demo',
    })
})
