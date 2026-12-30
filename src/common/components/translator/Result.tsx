/** """独立呈现流式译文、生词发音与结果操作，按需加载富文本渲染。""" */
import { lazy, memo, Suspense, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { LuAlertCircle, LuCornerDownLeft, LuLoader2, LuRotateCw, LuSparkles, LuStar, LuStarOff } from 'react-icons/lu'
import { getLangConfig } from '../../lang'
import { useSettings } from '../../hooks/useSettings'
import type { View } from '../../hooks/useTranslationTask'
import { isMacOS, isTauri } from '../../utils'
import { PhoneticText } from '../PhoneticText'
import { useInsertion } from './useDesktop'
import { useCollection } from './useCollection'
import { EmptyResult } from './EmptyResult'
import { Copy, Speak, Tool, type WordRange } from './Controls'
import type { Workspace } from './useWorkspace'

const Markdown = lazy(() => import('../Markdown').then((m) => ({ default: m.Markdown })))
const Latex = lazy(() => import('../LatexRenderer'))

/** Render unformatted streams as one text node until the final packet. */
const Content = memo(function Content({ view, range, pending }: { view: View; range: WordRange; pending: boolean }) {
    const {
        settings: { tts },
    } = useSettings()
    const lang = view.wordMode ? view.source : view.target
    const voice = tts?.voices?.find((v) => v.lang === lang)?.voice
    const { text, input } = view
    const format = input.action.outputRenderingFormat
    if (pending)
        return (
            <>
                {text}
                <i className='nt-caret' />
            </>
        )
    if (format === 'latex') return <Latex>{text}</Latex>
    if (format === 'markdown' || input.action.mode === 'explain-code')
        return (
            <Markdown
                speechLang={lang}
                speechText={input.text}
                ttsProvider={tts?.provider}
                ttsVoice={voice}
                ttsRate={tts?.rate}
                ttsVolume={tts?.volume}
            >
                {text}
            </Markdown>
        )
    let start = 0
    return (
        <>
            {text.split('\n').map((line, index) => {
                const offset = start
                start += line.length + 1
                const local: WordRange =
                    range && range[1] > offset && range[0] < offset + line.length
                        ? [Math.max(0, range[0] - offset), Math.min(line.length, range[1] - offset)]
                        : undefined
                return (
                    <div className='nt-line' key={index}>
                        <PhoneticText
                            text={line}
                            fallbackText={input.text}
                            lang={lang}
                            highlightRange={local}
                            provider={tts?.provider}
                            voice={voice}
                            rate={tts?.rate}
                            volume={tts?.volume}
                        />
                    </div>
                )
            })}
        </>
    )
})

/** Show controls only for an available result. */
function ResultTools({ workspace: w, highlight }: { workspace: Workspace; highlight: (r: WordRange) => void }) {
    const { t } = useTranslation()
    const { view, pending, complete } = w.output
    const { settings } = useSettings()
    const collection = useCollection(view, !!complete, settings.autoCollect)
    const insert = useInsertion(!pending ? view?.text ?? '' : '')
    if (pending) return <LuLoader2 className='nt-spin' />
    if (!view?.text) return null
    return (
        <div className='nt-tools'>
            {view.wordMode && (
                <>
                    <Tool
                        title={collection.saved ? t('Remove from collection') : t('Add to collection')}
                        onClick={collection.toggle}
                    >
                        <LuStar fill={collection.saved ? 'currentColor' : 'none'} />
                    </Tool>
                    <Tool title={t('Auto collect')} aria-pressed={collection.automatic} onClick={collection.auto}>
                        <LuStarOff />
                    </Tool>
                </>
            )}
            <Tool title={t('Retry')} onClick={() => w.run(w.draft, w.active, true)}>
                <LuRotateCw />
            </Tool>
            <Speak language={view.target} text={view.text} highlight={highlight} tts={settings.tts} />
            {isTauri() && (
                <Tool
                    title={t('Insert into previous input') + (isMacOS ? ' (⇧⌘↩)' : ' (Ctrl+Shift+Enter)')}
                    onClick={insert}
                >
                    <LuCornerDownLeft />
                </Tool>
            )}
            <Copy text={view.text} />
        </div>
    )
}

/** Give transport and provider errors a retry path. */
function Failure({ workspace: w }: { workspace: Workspace }) {
    const { t } = useTranslation()
    const error = w.output.error ?? ''
    const message = ['length', 'max_tokens'].includes(error) ? t('Chars Limited') : error
    const needsModel = message.includes('only supports translation')
    return (
        <div className='nt-failure' role='alert'>
            <LuAlertCircle />
            <span>{needsModel ? t('Select an AI model in Settings for this action.') : message}</span>
            <button type='button' onClick={() => w.run(w.draft, w.active, true)}>
                {t('Retry')}
            </button>
        </div>
    )
}

/** Keep the title and actions visible while long results scroll. */
export function Result({ workspace: w }: { workspace: Workspace }) {
    const { view, pending, stopped, error } = w.output
    const [range, setRange] = useState<WordRange>()
    const { t } = useTranslation()
    const title =
        view?.text && view.input.text !== w.draft.text
            ? t('Previous result')
            : w.active?.mode === 'translate' || !w.active
            ? t('Translation')
            : t('Result')
    return (
        <section className='nt-panel nt-result' aria-label={title}>
            <header>
                <h2>
                    <LuSparkles size={17} />
                    {title}
                </h2>
                {stopped && <small>{t('Stopped')}</small>}
                <ResultTools workspace={w} highlight={setRange} />
            </header>
            {error ? (
                <Failure workspace={w} />
            ) : view?.text ? (
                <div
                    className='nt-output'
                    key={view.input.text}
                    dir={getLangConfig(view.target).direction}
                    tabIndex={0}
                    aria-live='polite'
                    aria-busy={pending}
                >
                    <Suspense fallback={view.text}>
                        <Content view={view} range={range} pending={pending} />
                    </Suspense>
                </div>
            ) : pending ? (
                <div className='nt-loading' role='status'>
                    <i />
                    <i />
                    <i />
                </div>
            ) : (
                <EmptyResult />
            )}
        </section>
    )
}
