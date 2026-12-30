/** """验证写作回写顺序、错误释放和空输入清理。""" */
import { beforeEach, expect, it, vi } from 'vitest'
import { writeTranslation } from './writeTranslation'
import { translate, TranslateQuery } from '../common/translate'

const commands = vi.hoisted(() => ({
    showWritingIndicator: vi.fn().mockResolvedValue(undefined),
    writeToInput: vi.fn().mockResolvedValue(undefined),
    finishWriting: vi.fn().mockResolvedValue(undefined),
}))

vi.mock('./bindings', () => ({ commands }))
vi.mock('../common/lang', () => ({ detectLang: async () => 'en', intoLangCode: (lang: string) => lang }))
vi.mock('../common/translate', () => ({ translate: vi.fn() }))
beforeEach(() => {
    vi.clearAllMocks()
})

it('finishes exactly once after writing the last chunk', async () => {
    vi.mocked(translate).mockImplementationOnce(async (request: TranslateQuery) => {
        for (const content of ['one', 'two']) {
            await request.onMessage({ content, role: 'assistant', isWordMode: false })
        }
        request.onFinish('stop')
    })
    await writeTranslation('hello', 'zh-Hans')
    expect(commands.writeToInput.mock.calls).toEqual([['one'], ['two']])
    expect(commands.finishWriting).toHaveBeenCalledTimes(1)
    expect(commands.finishWriting.mock.invocationCallOrder[0]).toBeGreaterThan(
        commands.writeToInput.mock.invocationCallOrder[1]
    )
})

it('releases writing on provider failure', async () => {
    vi.mocked(translate).mockRejectedValueOnce(new Error('offline'))
    await expect(writeTranslation('hello', 'zh-Hans')).rejects.toThrow('offline')
    expect(commands.finishWriting).toHaveBeenCalledTimes(1)
    expect(commands.writeToInput).not.toHaveBeenCalled()
})

it('releases writing without sending an empty input', async () => {
    await writeTranslation('', 'zh-Hans')
    expect(translate).not.toHaveBeenCalled()
    expect(commands.finishWriting).toHaveBeenCalledTimes(1)
})
