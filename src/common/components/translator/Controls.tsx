/** """共用图标按钮、文字复制、发音和弹出菜单交互。""" */
import { useEffect, useRef, useState, type ButtonHTMLAttributes, type Ref } from 'react'
import { LuCheck, LuCopy } from 'react-icons/lu'
import { useTranslation } from 'react-i18next'
import toast from 'react-hot-toast/headless'
import { SpeakerIcon } from '../SpeakerIcon'
import { segmentSpeechText, type SpeechTextPart } from '../../tts/speech-segments'
import type { ISettings } from '../../types'
import type { LangCode } from '../../lang'

/** Provide accessible names and native tooltips. */
export function Tool({ title, children, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { title: string }) {
    return (
        <button type='button' className='nt-tool' title={title} aria-label={title} {...props}>
            {children}
        </button>
    )
}

/** Close popovers when moving outside or dismissing with Escape. */
export function usePopover() {
    const container = useRef<HTMLDivElement>(null)
    const [open, setOpen] = useState(false)
    useEffect(() => {
        if (!open) return
        const outside = (e: Event) => {
            if (!container.current?.contains(e.target as Node)) setOpen(false)
        }
        const close = (e: KeyboardEvent) => {
            if (e.key !== 'Escape') return
            setOpen(false)
            container.current?.querySelector('button')?.focus()
        }
        document.addEventListener('pointerdown', outside)
        document.addEventListener('focusin', outside)
        document.addEventListener('keydown', close)
        return () => {
            document.removeEventListener('pointerdown', outside)
            document.removeEventListener('focusin', outside)
            document.removeEventListener('keydown', close)
        }
    }, [open])
    return { container, open, setOpen }
}

/** Show confirmation inside the copy button. */
export function Copy({ text }: { text: string }) {
    const { t } = useTranslation()
    const [copied, setCopied] = useState(false)
    useEffect(() => {
        if (!copied) return
        const id = window.setTimeout(() => setCopied(false), 1500)
        return () => window.clearTimeout(id)
    }, [copied])
    const copy = async () => {
        try {
            await navigator.clipboard.writeText(text)
            setCopied(true)
        } catch {
            toast(t('Copy failed'))
        }
    }
    return (
        <Tool title={t('Copy to clipboard')} onClick={copy} disabled={!text}>
            {copied ? <LuCheck className='nt-ok' /> : <LuCopy />}
        </Tool>
    )
}

export type WordRange = [number, number] | undefined
interface SpeakProps {
    text: string
    language: LangCode
    tts: ISettings['tts']
    offset?: number
    speaker?: Ref<HTMLDivElement>
    highlight: (range: WordRange) => void
}

/** Segment at most once per utterance, then index boundaries in O(1). */
export function Speak({ text, language, tts, offset = 0, speaker, highlight }: SpeakProps) {
    const { t } = useTranslation()
    const words = useRef<SpeechTextPart[]>()
    useEffect(() => {
        words.current = undefined
    }, [text, language])
    const boundary = (index: number) => {
        words.current ??= segmentSpeechText(text, language).filter((part) => part.wordIndex !== undefined)
        const word = words.current[index]
        if (word) highlight([word.start + offset, word.end + offset])
    }
    return (
        <span className='nt-tool nt-speaker' title={t('Speak')}>
            <SpeakerIcon
                divRef={speaker}
                size={17}
                text={text}
                lang={language}
                provider={tts?.provider}
                voice={tts?.voices?.find((item) => item.lang === language)?.voice}
                rate={tts?.rate}
                volume={tts?.volume}
                onWordBoundary={boundary}
                onPlaybackEnd={() => highlight(undefined)}
            />
        </span>
    )
}
