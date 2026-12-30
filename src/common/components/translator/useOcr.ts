/** """统一处理拖放和文件选择，延迟加载 OCR 并释放识别线程。""" */
import { useCallback, useEffect, useRef, useState } from 'react'
import { getCurrentWebview } from '@tauri-apps/api/webview'
import { useTranslation } from 'react-i18next'
import toast from 'react-hot-toast/headless'
import { isTauri } from '../../utils'

const languages = 'eng+chi_sim+chi_tra+jpn+rus+kor'

/** Release the worker on both success and failure. */
async function recognize(image: Blob) {
    const { createWorker } = await import('tesseract.js')
    const worker = await createWorker()
    try {
        await worker.loadLanguage(languages)
        await worker.initialize(languages)
        return (await worker.recognize(image)).data.text
    } finally {
        await worker.terminate()
    }
}

/** Load native drops only after validating the file extension. */
async function readImage(path: string) {
    const ext = path.split('.').pop()?.toLowerCase()
    if (!ext || !['png', 'jpg', 'jpeg', 'gif'].includes(ext)) throw new Error('Invalid image')
    const { readFile } = await import('@tauri-apps/plugin-fs')
    return new Blob([await readFile(path)], { type: 'image/' + ext })
}

/** Keep a single in-flight recognition for each editor. */
export function useOcr(accept: (text: string) => void) {
    const { t } = useTranslation()
    const callback = useRef(accept)
    callback.current = accept
    const busy = useRef(false)
    const [reading, setReading] = useState(false)
    const process = useCallback(
        async (file: File | string) => {
            if (busy.current) return
            busy.current = true
            setReading(true)
            try {
                const image = typeof file === 'string' ? await readImage(file) : file
                if (!image.type.startsWith('image/')) throw new Error(t('Invalid image'))
                if (image.size > 1024 * 1024) throw new Error(t('File size must be less than 1MB'))
                const text = await recognize(image)
                if (text.trim()) callback.current(text)
                else toast(t('No text found'))
            } catch (error) {
                toast(error instanceof Error ? error.message : String(error))
            } finally {
                busy.current = false
                setReading(false)
            }
        },
        [t]
    )
    useNativeDrop(process)
    return { reading, process }
}

/** Listen for Tauri 2 file drops with late-registration cleanup. */
function useNativeDrop(process: (file: string) => Promise<void>) {
    useEffect(() => {
        if (!isTauri()) return
        const stop = getCurrentWebview().onDragDropEvent(({ payload }) => {
            if (payload.type === 'drop' && payload.paths.length === 1) void process(payload.paths[0])
        })
        return () => {
            void stop.then((dispose) => dispose())
        }
    }, [process])
}
