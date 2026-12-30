/** """先订阅再领取输入，串行消费冷启动和后续唤起通知。""" */
import { useEffect, useRef } from 'react'
import { listen, type UnlistenFn } from '@tauri-apps/api/event'
import { commands } from './bindings'

/** Subscribe before checking for an earlier input. */
export function usePendingInput(writing: boolean, onText: (text: string) => void | Promise<void>) {
    const handler = useRef(onText)
    handler.current = onText
    useEffect(() => {
        let closed = false
        let off: UnlistenFn | undefined
        let queue = Promise.resolve()
        const take = async () => {
            if (closed) return
            const text = await commands.takePendingInput(writing)
            if (!text) return
            if (!closed) await handler.current(text)
            else if (writing) await commands.finishWriting()
        }
        const drain = () => {
            queue = queue.then(take).catch(console.error)
        }
        listen(writing ? 'writing-ready' : 'selection-ready', drain)
            .then((stop) => {
                if (closed) return stop()
                off = stop
                drain()
            })
            .catch(console.error)
        return () => {
            closed = true
            off?.()
        }
    }, [writing])
}
