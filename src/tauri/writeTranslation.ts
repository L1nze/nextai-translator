/** """顺序写入译文，无论成功、取消还是失败都释放写作状态。""" */
import { detectLang, intoLangCode } from '../common/lang'
import { translate } from '../common/translate'
import { commands } from './bindings'

/** Wait for each chunk before submitting the next one. */
export async function writeTranslation(text: string, target: string) {
    try {
        if (!text || !target) return
        await commands.showWritingIndicator(target).catch(console.error)
        const source = await detectLang(text)
        const now = String(Date.now())
        await translate({
            writing: true,
            action: { idx: 0, name: 'writing', mode: 'translate', updatedAt: now, createdAt: now },
            signal: new AbortController().signal,
            text,
            detectFrom: source,
            detectTo: intoLangCode(target),
            onMessage: async ({ content }) => {
                if (content) await commands.writeToInput(content)
            },
            onFinish: () => undefined,
            onError: (error) => console.error('Writing failed', error),
        })
    } finally {
        await commands.finishWriting()
    }
}
