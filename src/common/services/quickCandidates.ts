/** """从当前选区、鼠标下的词和所在行构造本地候选，不发送历史记录。""" */
import type { AxContext, Candidate } from '../components/QuickTranslator'

/** Prefer explicit selection, then the requested line or word. */
export function quickCandidates(context: AxContext, wide: boolean): Candidate[] {
    const selected = context.selectedText.trim()
    const hover = context.hoveredText.trim()
    const lines = context.paragraphs.map((line) => line.trim())
    const items = selected ? [selected] : wide ? [...lines, hover] : [hover, ...lines]
    if (!items.some(Boolean)) items.push(context.focusedText.trim().slice(0, 600))
    return [...new Set(items.filter(Boolean))].slice(0, 4).map((text) => ({
        text,
        type: /\s/.test(text) ? 'sentence' : 'word',
        reason: text,
    }))
}
