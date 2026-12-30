/* eslint-disable camelcase */
import { urlJoin } from 'url-join-ts'
import { getRecommendedOpenAIAPIPath, OPENAI_RESPONSES_API_PATH } from '../openai-api-path'
import { getUniversalFetch } from '../universal-fetch'
import { defaultAPIURL, defaultAPIURLPath, fetchSSE, getSettings } from '../utils'
import type { ISettings } from '../types'
import { OpenAIStream } from './openaiStream'
import { AbstractEngine } from './abstract-engine'
import { IMessageRequest, IModel } from './interfaces'

export abstract class AbstractOpenAI extends AbstractEngine {
    /** Keep credentials and model in one snapshot. */
    constructor(protected readonly settings?: ISettings) {
        super()
    }

    private isResponsesAPIPath(apiURLPath: string): boolean {
        return /\/responses\b/.test(apiURLPath)
    }

    private shouldUseResponsesAPI(apiURL: string, apiURLPath: string, model: string): boolean {
        if (this.isResponsesAPIPath(apiURLPath)) {
            return true
        }

        const normalizedAPIURL = apiURL.replace(/\/+$/, '')
        const isOpenAIOfficialEndpoint = normalizedAPIURL === defaultAPIURL
        const usesDefaultChatCompletionsPath = apiURLPath === defaultAPIURLPath
        if (!isOpenAIOfficialEndpoint || !usesDefaultChatCompletionsPath) {
            return false
        }
        return getRecommendedOpenAIAPIPath(model) === OPENAI_RESPONSES_API_PATH
    }

    async listModels(apiKey: string | undefined): Promise<IModel[]> {
        if (!apiKey) {
            return []
        }
        const apiKey_ = apiKey.split(',')[0]
        const apiUrl = await this.getAPIURL()
        const url = urlJoin(apiUrl, '/v1/models')
        const headers = {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${apiKey_}`,
        }
        const fetcher = getUniversalFetch()
        const resp = await fetcher(url, {
            method: 'GET',
            headers,
        })
        const data = await resp.json()
        return (
            data.data
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                .filter((model: any) => {
                    if (apiUrl === 'https://api.openai.com') {
                        return model.id.includes('gpt')
                    }
                    return ['text-', 'dall-', 'tts-', 'winsper-', 'davinci', 'babbage'].every(
                        (it) => !(model.id as string).startsWith(it)
                    )
                })
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                .map((model: any) => {
                    return {
                        id: model.id,
                        name: model.id,
                    }
                })
        )
    }

    async getModel() {
        return await this.getAPIModel()
    }

    abstract getAPIModel(): Promise<string>
    abstract getAPIKey(): Promise<string>
    abstract getAPIURL(): Promise<string>
    abstract getAPIURLPath(): Promise<string>

    async getHeaders(): Promise<Record<string, string>> {
        const apiKey = await this.getAPIKey()
        return {
            'User-Agent':
                'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) chatall/1.29.40 Chrome/114.0.5735.134 Safari/537.36',
            'Content-Type': 'application/json',
            ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
        }
    }

    async isChatAPI(): Promise<boolean> {
        return true
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    async getBaseRequestBody(modelParam?: string): Promise<Record<string, any>> {
        const model = modelParam || (await this.getAPIModel())
        const modelLower = model.toLowerCase()

        // Use standard parameters for traditional models
        if (/^gpt-[34]/.test(modelLower)) {
            return {
                model,
                temperature: 0,
                top_p: 1,
                frequency_penalty: 1,
                presence_penalty: 1,
                stream: true,
            }
        }

        // o-series Early reasoning models only support low / medium / high
        if (/^o[134]/.test(modelLower)) {
            return { model, stream: true, reasoning_effort: 'low' }
        }

        // GPT-5 pro models are extended-reasoning — use 'low' like o-series
        if (/^gpt-5(\.0)?(-mini|-nano)?-pro\b/.test(modelLower)) {
            return { model, stream: true, reasoning_effort: 'low' }
        }

        // GPT-5 chat/code/instant models are non-reasoning — no reasoning_effort
        if (/-chat|-code|instant/.test(modelLower) && /^gpt-5/.test(modelLower)) {
            return { model, stream: true }
        }

        // GPT-5.1+ and future sub-versions — use minimal parameters to avoid deprecated param errors
        if (/^gpt-5\.[1-9]/.test(modelLower)) {
            return { model, stream: true }
        }

        // Only the undotted gpt-5 series (gpt-5 / gpt-5-mini / gpt-5-nano,
        // including dated suffixes) supports reasoning_effort 'minimal';
        // dotted successors dropped it, so any gpt-5.x that slipped past the
        // guards above must not receive it (#1853).
        if (/^gpt-5(-mini|-nano)?(\b|-)/.test(modelLower) && !/^gpt-5\./.test(modelLower)) {
            return { model, stream: true, reasoning_effort: 'minimal' }
        }

        // Use minimal parameters for GPT-5.1 and future models to avoid errors caused by deprecated parameters
        return { model, stream: true }
    }

    // Whether `reasoning_effort: 'none'` may be sent for the given model to disable thinking.
    // `none` is only a valid value for OpenAI's GPT-5.1+ reasoning models, and strict providers
    // (e.g. DeepSeek) reject it outright (#1879), so the conservative default only allows it for
    // GPT-5.1+. AbstractOpenAI is the shared base class for many OpenAI-compatible providers;
    // lenient or local servers that tolerate the param for any model and honor it for hybrid
    // reasoning models (e.g. Ollama / LM Studio with Qwen3) override this to return true (#1881).
    protected supportsReasoningEffortNone(model: string): boolean {
        return /^gpt-5\.[1-9]/.test(model.toLowerCase())
    }

    async sendMessage(req: IMessageRequest): Promise<void> {
        const apiURL = await this.getAPIURL()
        const apiURLPath = await this.getAPIURLPath()
        const model = req.modelOverride || (await this.getAPIModel())
        const useResponsesAPI = this.shouldUseResponsesAPI(apiURL, apiURLPath, model)
        const targetAPIURLPath = useResponsesAPI ? OPENAI_RESPONSES_API_PATH : apiURLPath
        const url = urlJoin(apiURL, targetAPIURLPath)
        const headers = await this.getHeaders()
        const isChatAPI = await this.isChatAPI()
        const body = await this.getBaseRequestBody(model)
        const settings = this.settings ?? (await getSettings())
        const thinkingEnabled =
            (req.mode === 'polishing' || req.mode === 'summarize') && settings.polishingSummarizeThinkingEnabled
        if (!thinkingEnabled && this.supportsReasoningEffortNone(model)) {
            body['reasoning_effort'] = 'none'
        }
        if (useResponsesAPI) {
            if (body.reasoning_effort !== undefined) {
                body['reasoning'] = {
                    ...(typeof body.reasoning === 'object' ? body.reasoning : {}),
                    effort: body.reasoning_effort,
                }
                delete body.reasoning_effort
            }
            if (body.max_tokens !== undefined && body.max_output_tokens === undefined) {
                body.max_output_tokens = body.max_tokens
                delete body.max_tokens
            }
            delete body.temperature
            delete body.top_p
            delete body.frequency_penalty
            delete body.presence_penalty
            body['input'] = req.commandPrompt
            if (req.rolePrompt) {
                body['instructions'] = req.rolePrompt
            }
            delete body['messages']
            delete body['prompt']
            delete body['stop']
        } else if (!isChatAPI) {
            // Azure OpenAI Service supports multiple API.
            // We should check if the settings.apiURLPath is match `/deployments/{deployment-id}/chat/completions`.
            // If not, we should use the legacy parameters.
            if (req.rolePrompt) {
                body[
                    'prompt'
                ] = `<|im_start|>user\n${req.rolePrompt}\n\n${req.commandPrompt}\n<|im_end|>\n<|im_start|>assistant\n`
            } else {
                body['prompt'] = `<|im_start|>user\n${req.commandPrompt}\n<|im_end|>\n<|im_start|>assistant\n`
            }
            body['stop'] = ['<|im_end|>']
        } else {
            const messages = [
                {
                    role: 'user',
                    content: req.rolePrompt ? req.rolePrompt + '\n\n' + req.commandPrompt : req.commandPrompt,
                },
            ]
            body['messages'] = messages
        }
        const stream = new OpenAIStream(req, useResponsesAPI, isChatAPI)
        await fetchSSE(url, {
            method: 'POST',
            headers,
            body: JSON.stringify(body),
            signal: req.signal,
            onStatusCode: req.onStatusCode,
            onMessage: (data) => stream.receive(data),
            onError: (error) => stream.fail(error),
            isDone: () => stream.done,
        })
        if (!stream.done) stream.fail('Response ended before completion')
    }
}
