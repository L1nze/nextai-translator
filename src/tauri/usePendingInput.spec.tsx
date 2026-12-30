/** """模拟窗口监听延迟，验证冷启动首条输入不丢失、不重复。""" */
import React from 'react'
import { createRoot } from 'react-dom/client'
import { act } from 'react-dom/test-utils'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { usePendingInput } from './usePendingInput'

const ipc = vi.hoisted(() => ({ listen: vi.fn(), takePendingInput: vi.fn(), finishWriting: vi.fn() }))
vi.mock('@tauri-apps/api/event', () => ({ listen: ipc.listen }))
vi.mock('./bindings', () => ({ commands: ipc }))

const receive = vi.fn()
const stop = vi.fn()

/** Mount the same input consumer as the translator. */
function Listener() {
    usePendingInput(false, receive)
    return null
}

beforeEach(() => {
    vi.clearAllMocks()
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
})

afterEach(() => {
    vi.unstubAllGlobals()
})

it('claims the pending selection once if the ready event overlaps mounting', async () => {
    const root = createRoot(document.createElement('div'))
    ipc.takePendingInput.mockResolvedValueOnce('cold').mockResolvedValue(null)
    ipc.listen.mockImplementationOnce(async (_name: string, ready: () => void) => {
        ready()
        return stop
    })
    await act(async () => root.render(<Listener />))
    expect(receive.mock.calls).toEqual([['cold']])
    ipc.takePendingInput.mockResolvedValueOnce('next')
    await act(async () => ipc.listen.mock.calls[0][1]())
    expect(receive.mock.calls).toEqual([['cold'], ['next']])
    act(() => root.unmount())
    expect(stop).toHaveBeenCalledTimes(1)
})

it('unsubscribes if registration completes after unmount', async () => {
    const root = createRoot(document.createElement('div'))
    let register: (off: () => void) => void = () => undefined
    ipc.listen.mockImplementationOnce(
        () =>
            new Promise((resolve) => {
                register = resolve
            })
    )
    await act(async () => root.render(<Listener />))
    act(() => root.unmount())
    await act(async () => register(stop))
    expect(stop).toHaveBeenCalledTimes(1)
    expect(ipc.takePendingInput).not.toHaveBeenCalled()
})
