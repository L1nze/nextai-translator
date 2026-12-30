/** """原文编辑、选词、朗读、粘贴和图片识别。""" */
import { useEffect, useRef, useState, type RefObject, type KeyboardEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { LuType, LuClipboardPaste, LuScanLine, LuX, LuCornerDownLeft, LuSquare, LuLoader2 } from 'react-icons/lu'
import toast from 'react-hot-toast/headless'
import { getLangConfig } from '../../lang'
import { useSettings } from '../../hooks/useSettings'
import { Copy, Speak, Tool, type WordRange } from './Controls'
import { useOcr } from './useOcr'
import type { Workspace } from './useWorkspace'

interface EditorProps {
    workspace: Workspace
    editor: RefObject<HTMLTextAreaElement>
}

/** Avoid rendering a second copy of ordinary unmarked text. */
function marks(value: string, words: string[], range: WordRange) {
    if (range)
        return (
            <>
                {value.slice(0, range[0])}
                <mark>{value.slice(...range)}</mark>
                {value.slice(range[1])}
            </>
        )
    const values = words.filter(Boolean).map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    if (!values.length) return null
    const parts = value.split(new RegExp('(' + values.join('|') + ')', 'gi'))
    return parts.map((part, i) => (i % 2 ? <mark key={i}>{part}</mark> : part))
}

/** Enter submits, while IME composition and Shift+Enter stay native. */
export function shouldSubmit(event: KeyboardEvent<HTMLTextAreaElement>) {
    return (
        event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing && event.nativeEvent.keyCode !== 229
    )
}

/** Mirror only active highlights and synchronize scrolling. */
function TextInput({ workspace: w, editor, range }: EditorProps & { range: WordRange }) {
    const { t } = useTranslation()
    const mirror = useRef<HTMLDivElement>(null)
    const { text, selectedWord, highlights } = w.draft
    const marked = range || selectedWord || highlights.length
    const sync = () => {
        if (mirror.current) mirror.current.scrollTop = editor.current?.scrollTop ?? 0
    }
    useEffect(sync, [editor, marked, text])
    const select = () => {
        const field = editor.current
        if (!field) return
        const { selectionStart: start, selectionEnd: end } = field
        w.selectWord(end - start === text.length ? '' : text.slice(start, end).trim())
    }
    return (
        <div
            className='nt-writing'
            dir={getLangConfig(w.source ?? 'en').direction}
            data-code={w.active?.mode === 'explain-code'}
        >
            {!!marked && (
                <div className='nt-mirror' aria-hidden='true' ref={mirror}>
                    {marks(text, selectedWord ? [selectedWord] : highlights, range)}
                    {'\n'}
                </div>
            )}
            <textarea
                ref={editor}
                value={text}
                aria-label={t('Original Text')}
                spellCheck={false}
                placeholder={t('Type or paste text here…')}
                onChange={(e) => w.edit(e.target.value)}
                onMouseUp={select}
                onScroll={sync}
                onKeyDown={(event) => {
                    if (!shouldSubmit(event)) return
                    event.preventDefault()
                    w.run(w.draft, w.active, w.output.view?.input.text === w.draft.text)
                }}
            />
        </div>
    )
}

/** Read pasted text only upon a button click. */
async function paste({ workspace, editor }: EditorProps, failed: string) {
    try {
        const text = await navigator.clipboard.readText()
        if (text) workspace.edit(text)
        editor.current?.focus()
    } catch {
        toast(failed)
    }
}

/** Place editing tools beside the primary action. */
function EditorTools({
    workspace: w,
    editor,
    range,
    openImage,
}: EditorProps & {
    range: (r: WordRange) => void
    openImage: () => void
}) {
    const { t } = useTranslation()
    const { text, selectedWord } = w.draft
    const { settings } = useSettings()
    const speaker = useRef<HTMLDivElement>(null)
    useEffect(() => {
        if (selectedWord && settings.readSelectedWordsFromInputElementsText !== false) speaker.current?.click()
    }, [selectedWord, settings.readSelectedWordsFromInputElementsText])
    return (
        <div className='nt-tools'>
            <Tool title={t('Upload an image for OCR translation')} onClick={openImage}>
                <LuScanLine />
                {!text && <span>{t('Image')}</span>}
            </Tool>
            <Tool title={t('Paste')} onClick={() => paste({ workspace: w, editor }, t('Paste with Ctrl+V'))}>
                <LuClipboardPaste />
                {!text && <span>{t('Paste')}</span>}
            </Tool>
            {!!text && (
                <>
                    <Speak
                        speaker={speaker}
                        text={selectedWord || text}
                        tts={settings.tts}
                        language={w.source ?? 'en'}
                        offset={selectedWord ? text.indexOf(selectedWord) : 0}
                        highlight={range}
                    />
                    <Copy text={text} />
                    <Tool
                        title={t('Clear input')}
                        onClick={() => {
                            w.edit('')
                            editor.current?.focus()
                        }}
                    >
                        <LuX />
                    </Tool>
                    <span className='nt-count'>{t('{{count}} chars', { count: text.length })}</span>
                </>
            )}
        </div>
    )
}

/** Switch the action button to stop during requests. */
function Submit({ workspace: w }: { workspace: Workspace }) {
    const { t } = useTranslation()
    const busy = w.output.pending
    const title = w.active?.mode ? t(w.active.name) : w.active?.name || t('Translate')
    return (
        <button
            type='button'
            disabled={!busy && !w.draft.text.trim()}
            className='nt-submit'
            onClick={() => (busy ? w.stop() : w.run(w.draft, w.active, w.output.view?.input.text === w.draft.text))}
        >
            {busy ? (
                <>
                    <LuSquare size={14} />
                    {t('Stop')}
                </>
            ) : (
                <>
                    <span>{title}</span>
                    <kbd>
                        <LuCornerDownLeft size={13} />
                    </kbd>
                </>
            )}
        </button>
    )
}

/** Accept local images via the native file picker or drag-and-drop. */
export function Editor(props: EditorProps) {
    const { workspace: w } = props
    const picker = useRef<HTMLInputElement>(null)
    const [range, setRange] = useState<WordRange>()
    const { t } = useTranslation()
    const { reading, process } = useOcr((text) => w.run({ ...w.draft, text, selectedWord: '', highlights: [] }))
    return (
        <section
            className='nt-panel nt-editor'
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
                e.preventDefault()
                if (e.dataTransfer.files.length === 1) void process(e.dataTransfer.files[0])
            }}
        >
            <input
                hidden
                type='file'
                accept='image/*'
                ref={picker}
                onChange={(e) => {
                    const image = e.target.files?.[0]
                    if (image) void process(image)
                    e.currentTarget.value = ''
                }}
            />
            <div className='nt-original-label'>
                <LuType size={17} />
                {t('Original Text')}
            </div>
            <TextInput {...props} range={range} />
            <div className='nt-editor-foot'>
                {reading ? (
                    <span role='status'>
                        <LuLoader2 className='nt-spin' /> {t('Recognizing text…')}
                    </span>
                ) : (
                    <EditorTools {...props} range={setRange} openImage={() => picker.current?.click()} />
                )}
                <Submit workspace={w} />
            </div>
        </section>
    )
}
