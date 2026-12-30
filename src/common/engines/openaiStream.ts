/** """统一解析两类流式响应，保留末包内容并保证只结束一次。""" */
import type { IMessageRequest } from './interfaces'

interface Packet {
    type?: string
    message?: string
    error?: { message?: string } | string
    x_groq?: { error?: string }
    choices?: Array<{ delta?: { content?: string; role?: string }; text?: string; finish_reason?: string }>
    delta?: string
    text?: string
    response?: {
        error?: { message?: string }
        incomplete_details?: { reason?: string }
        output_text?: string
        output?: Array<{ content?: Array<{ type?: string; text?: string }> }>
    }
}

/** Read the text fallback on a completed response. */
function outputText(response: Packet['response']) {
    return (
        response?.output_text ??
        response?.output
            ?.flatMap((item) => item.content ?? [])
            .filter((part) => part.type === 'output_text')
            .map((part) => part.text ?? '')
            .join('') ??
        ''
    )
}

/** Extract errors returned inside successful HTTP responses. */
function messageFor(error: unknown) {
    const data = error as { detail?: unknown; error?: { message?: unknown } | string; message?: unknown }
    const inner = typeof data?.error === 'string' ? data.error : data?.error?.message
    const message = data?.detail ?? inner ?? data?.message ?? error ?? 'Unknown error'
    return typeof message === 'string' ? message : JSON.stringify(message)
}

/** Interpret stream events from a single model request. */
export class OpenAIStream {
    private finished = false
    private hasText = false

    /** Bind the protocol and its callbacks. */
    constructor(
        private req: IMessageRequest,
        private responses: boolean,
        private chat: boolean
    ) {}

    /** Ignore late packets, cancellation and duplicate finishes. */
    get done() {
        return this.finished || this.req.signal.aborted
    }

    /** Signal a single terminal result. */
    private finish(reason: string) {
        if (this.done) return
        this.finished = true
        this.req.onFinished(reason)
    }

    /** Forward the provider's actual error before the terminal signal. */
    fail(error: unknown) {
        if (this.done) return
        this.req.onError(messageFor(error))
        this.finish('error')
    }

    /** Decode a single data event. */
    async receive(data: string) {
        if (this.done) return
        if (data.trim() === '[DONE]') return this.finish('stop')
        let packet: Packet
        try {
            packet = JSON.parse(data)
        } catch {
            return this.fail('Cannot parse response JSON')
        }
        if (packet.error || packet.x_groq?.error) return this.fail(packet.x_groq?.error ?? packet)
        if (this.responses) return this.response(packet)
        const choice = packet.choices?.[0]
        if (!choice) return
        const content = this.chat ? choice.delta?.content : choice.text
        if (content) await this.req.onMessage({ content, role: this.chat ? choice.delta?.role ?? '' : '' })
        if (choice.finish_reason) this.finish(choice.finish_reason)
    }

    /** Use full text only if the stream emitted no deltas. */
    private async response({ type, delta, text, response, message }: Packet) {
        if (type === 'error' || type === 'response.failed') return this.fail(response?.error ?? message)
        if (type === 'response.incomplete') return this.finish(response?.incomplete_details?.reason ?? 'incomplete')
        let content = ''
        if (type === 'response.output_text.delta') content = delta ?? ''
        if (type === 'response.output_text.done' && !this.hasText) content = text ?? ''
        if (type === 'response.completed' && !this.hasText) content = outputText(response)
        if (content) {
            this.hasText = true
            await this.req.onMessage({ content, role: 'assistant' })
        }
        if (type === 'response.completed') this.finish('stop')
    }
}
