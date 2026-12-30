/** """快速翻译浮层，仅在遇到富文本时加载 Markdown。""" */
import { lazy, Suspense } from 'react'
import { useTranslation } from 'react-i18next'
import { RxCross2 } from 'react-icons/rx'
import { useTheme } from '../hooks/useTheme'
import { useSettings } from '../hooks/useSettings'
import { SpinnerIcon } from './SpinnerIcon'
import { useQuickStyles } from './quickStyles'
import { useQuickTranslation } from './useQuickTranslation'
import './translator/surface.css'

const Markdown = lazy(() => import('./Markdown').then((m) => ({ default: m.Markdown })))

export interface AxContext {
    focusedText: string
    focusedRole: string
    selectedText: string
    hoveredText: string
    hoveredRole: string
    appName: string
    appBundleId: string
    mouseX: number
    mouseY: number
    paragraphs: string[]
    truncated: boolean
}

export type CandidateType = 'word' | 'phrase' | 'sentence'

export interface Candidate {
    text: string
    type: CandidateType
    reason: string
}

export interface QuickTranslatorProps {
    fetchContext: (wide: boolean) => Promise<AxContext>
    onClose: () => void
    onHide: () => void
}

/** Avoid reparsing the whole translation for every delta. */
function QuickText({ text, loading }: { text: string; loading: boolean }) {
    if (loading || !/[*#`_[>|~]|^\s*[-+] /m.test(text)) return <span style={{ whiteSpace: 'pre-wrap' }}>{text}</span>
    return (
        <Suspense fallback={text}>
            <Markdown>{text}</Markdown>
        </Suspense>
    )
}

/** Present the active candidate, output and retry controls. */
export function QuickTranslator(props: QuickTranslatorProps) {
    const { t } = useTranslation()
    const { theme, themeType } = useTheme()
    const { settings } = useSettings()
    const styles = useQuickStyles({ theme, themeType })
    const { onClose } = props
    const {
        ctx,
        candidates,
        activeIndex,
        pickerLoading,
        pickerError,
        translation,
        translating,
        translateError,
        wideUsed,
        runPicker,
        onSelectCandidate,
        onExpandContext,
    } = useQuickTranslation(props)
    const hostLabel = ctx?.appName ?? ''

    const activeCandidate = candidates[activeIndex]

    return (
        <div className={styles.container + ' nt-surface'} data-theme={themeType}>
            <div className={styles.header} data-tauri-drag-region>
                <div className={styles.brand}>
                    <span className={styles.dot} />
                    <span className={styles.title}>{t('Quick Translator')}</span>
                    {hostLabel && (
                        <>
                            <span className={styles.titleSeparator}>·</span>
                            <span className={styles.titleHost} title={hostLabel}>
                                {hostLabel}
                            </span>
                        </>
                    )}
                </div>
                <button className={styles.closeBtn} onClick={onClose} title={t('Close')}>
                    <RxCross2 size={13} />
                </button>
            </div>
            <div className={styles.candidatesArea}>
                {pickerLoading && candidates.length === 0 && (
                    <div className={styles.candidatesEmpty}>
                        <SpinnerIcon size={12} />
                        <span>{t('Detecting what you are reading…')}</span>
                    </div>
                )}
                {!pickerLoading && pickerError && candidates.length === 0 && (
                    <div className={styles.candidatesEmpty}>
                        <span>{pickerError}</span>
                    </div>
                )}
                {candidates.map((c, idx) => (
                    <button
                        key={`${c.text}-${idx}`}
                        className={`${styles.chip} ${idx === activeIndex ? styles.chipActive : ''}`}
                        onClick={() => onSelectCandidate(idx)}
                        title={c.reason}
                    >
                        <span className={styles.chipKind}>{t(c.type)}</span>
                        <span className={styles.chipText}>{c.text}</span>
                    </button>
                ))}
            </div>
            {(candidates.length > 0 || translating || translation || translateError) && (
                <div className={styles.divider} />
            )}
            <div className={styles.translationArea} style={{ fontSize: settings.fontSize }}>
                {translateError && <div className={styles.errorMsg}>{translateError}</div>}
                {!translation && translating && (
                    <div className={styles.translationPlaceholder}>
                        <SpinnerIcon size={12} />
                        <span>
                            {activeCandidate
                                ? t('Translating “{{text}}”…', { text: activeCandidate.text })
                                : t('Translating…')}
                        </span>
                    </div>
                )}
                {translation && (
                    <div>
                        <QuickText text={translation} loading={translating} />
                        {translating && <span className={styles.caret} />}
                    </div>
                )}
            </div>
            <div className={styles.footer}>
                <div className={styles.footerHint}>
                    <span className={styles.kbd}>esc</span>
                    <span>{t('close')}</span>
                    {ctx?.truncated && (
                        <>
                            <span style={{ opacity: 0.4, margin: '0 4px' }}>·</span>
                            <span>{t('context truncated')}</span>
                        </>
                    )}
                </div>
                <div style={{ display: 'flex', gap: 2 }}>
                    <button className={styles.actionBtn} onClick={onExpandContext} disabled={pickerLoading || wideUsed}>
                        {wideUsed ? t('wider context') : t('use wider context')}
                    </button>
                    <button className={styles.actionBtn} onClick={() => runPicker(wideUsed)} disabled={pickerLoading}>
                        {t('re-detect')}
                    </button>
                </div>
            </div>
        </div>
    )
}
