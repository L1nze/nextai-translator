/** """验证快速翻译本地候选的优先级、去重和空值处理。""" */
import { expect, it } from 'vitest'
import { quickCandidates } from './quickCandidates'
import type { AxContext } from '../components/QuickTranslator'

const context = {
    selectedText: '',
    hoveredText: 'demo',
    focusedText: '',
    paragraphs: ['a demo line', 'demo'],
} as AxContext

it('never includes surrounding text with an explicit selection', () => {
    const result = quickCandidates({ ...context, selectedText: ' selected ' }, true)
    expect(result.map((item) => item.text)).toEqual(['selected'])
})

it('prioritizes a word or the expanded line and removes duplicates', () => {
    expect(quickCandidates(context, false).map((item) => item.text)).toEqual(['demo', 'a demo line'])
    expect(quickCandidates(context, true).map((item) => item.text)).toEqual(['a demo line', 'demo'])
})

it('does not invent candidates when the host cannot provide text', () => {
    expect(quickCandidates({ ...context, hoveredText: '', paragraphs: [] }, false)).toEqual([])
})
