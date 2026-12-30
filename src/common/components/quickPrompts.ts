/** """为支持上下文推荐的引擎组装候选提示并解析返回内容。""" */
import type { AxContext, Candidate, CandidateType } from './QuickTranslator'

function clipText(text: string, max = 180): string {
    if (!text) return ''
    const flat = text.replace(/\s+/g, ' ').trim()
    return flat.length > max ? flat.slice(0, max) + '…' : flat
}

function summarizeContext(ctx: AxContext): string {
    const parts: string[] = []
    if (ctx.selectedText.trim()) parts.push(`USER_SELECTED: "${clipText(ctx.selectedText, 200)}"`)
    if (ctx.hoveredText.trim()) parts.push(`UNDER_CURSOR: "${clipText(ctx.hoveredText, 220)}"`)
    if (ctx.focusedText.trim()) parts.push(`FOCUSED_ELEMENT: "${clipText(ctx.focusedText, 600)}"`)
    if (ctx.paragraphs.length) {
        const joined = ctx.paragraphs.map((p) => clipText(p, 280)).join('\n')
        parts.push(`WINDOW_PARAGRAPHS:\n${joined}`)
    }
    if (ctx.appName) parts.push(`APP: ${ctx.appName}${ctx.appBundleId ? ` (${ctx.appBundleId})` : ''}`)
    return parts.join('\n\n')
}

export function summarizeHistory(items: Array<{ text: string; createdAt: number }>): string {
    if (!items.length) return 'No prior lookups recorded.'
    const now = Date.now()
    const day = 24 * 60 * 60 * 1000
    const buckets = { week: 0, month: 0, quarter: 0, older: 0 }
    const lengths: number[] = []
    const recent: string[] = []
    for (const item of items) {
        const age = now - item.createdAt
        if (age < 7 * day) buckets.week += 1
        else if (age < 30 * day) buckets.month += 1
        else if (age < 90 * day) buckets.quarter += 1
        else buckets.older += 1
        lengths.push(item.text.trim().split(/\s+/).length)
        if (recent.length < 25) recent.push(item.text.trim())
    }
    const avgLen = lengths.length ? Math.round((lengths.reduce((a, b) => a + b, 0) / lengths.length) * 10) / 10 : 0
    const longish = items
        .filter((i) => i.text.trim().split(/\s+/).length >= 3)
        .slice(0, 8)
        .map((i) => i.text.trim())
    return [
        `Recent counts — 7d:${buckets.week}, 30d:${buckets.month}, 90d:${buckets.quarter}, older:${buckets.older}.`,
        `Average lookup length: ${avgLen} words.`,
        recent.length ? `Sample recent lookups: ${recent.slice(0, 12).join('; ')}` : '',
        longish.length ? `Sample multi-word lookups: ${longish.join('; ')}` : '',
    ]
        .filter(Boolean)
        .join('\n')
}

export function buildPickerPrompts(ctx: AxContext, historyHint: string, targetLang: string) {
    const role = `You assist an English learner. The user can read but sometimes wants to look up a word, phrase, or sentence that appears in the screen reader text in front of them. Their typical lookup history reveals their level. Pick at most 4 candidates that they are most likely to want translated next. Prefer the rarest/most novel content over common words they would already know.

Target language for translation is ${targetLang}.

Output format — exactly one candidate per line, no preamble, no JSON, no markdown:
TYPE :: TEXT :: REASON
Where TYPE is one of word, phrase, sentence. TEXT is the exact span as it appears on screen (do not paraphrase). REASON is one short clause explaining why this candidate matters to this user.

Order candidates from most likely to least likely. Output 1–4 lines.`

    const userCtx = summarizeContext(ctx)
    const command = `User lookup history fingerprint:\n${historyHint}\n\nScreen context:\n${userCtx}\n\nReturn candidates now.`
    return { rolePrompt: role, commandPrompt: command }
}

export function parseCandidates(stream: string): Candidate[] {
    const out: Candidate[] = []
    const lines = stream.split('\n')
    for (const raw of lines) {
        const line = raw.trim()
        if (!line) continue
        const m = line.match(/^([0-9]+[).\s]+)?(word|phrase|sentence)\s*::\s*(.+?)\s*::\s*(.+)$/i)
        if (!m) continue
        const type = m[2].toLowerCase() as CandidateType
        const text = m[3].trim().replace(/^"|"$/g, '').replace(/^'|'$/g, '')
        const reason = m[4].trim()
        if (text && reason) out.push({ text, type, reason })
    }
    return out
}
