/** """Manage translation actions and their display order in IndexedDB.""" */
import { builtinActionModes } from '../constants'
import { Provider } from '../engines'
import { TranslateMode } from '../translate'
import { Action, ActionOutputRenderingFormat, getLocalDB } from './db'

export interface ICreateActionOption {
    name: string
    mode?: TranslateMode
    icon?: string
    rolePrompt?: string
    commandPrompt?: string
    outputRenderingFormat?: ActionOutputRenderingFormat
    provider?: Provider
    apiModel?: string
}

export interface IUpdateActionOption {
    idx?: number
    name?: string
    mode?: TranslateMode
    icon?: string
    rolePrompt?: string
    commandPrompt?: string
    outputRenderingFormat?: ActionOutputRenderingFormat
    provider?: Provider
    apiModel?: string
}

class ActionService {
    private get db() {
        return getLocalDB()
    }

    async create(opt: ICreateActionOption): Promise<Action> {
        if (!opt.name) {
            throw new Error('name is required')
        }
        return this.db.transaction('rw', this.db.action, async () => {
            const now = new Date().valueOf().toString()
            const action: Action = {
                idx: await this.db.action.count(),
                name: opt.name,
                mode: opt.mode,
                icon: opt.icon,
                rolePrompt: opt.rolePrompt,
                commandPrompt: opt.commandPrompt,
                outputRenderingFormat: opt.outputRenderingFormat,
                provider: opt.provider,
                apiModel: opt.apiModel,
                createdAt: now,
                updatedAt: now,
            }
            const id = await this.db.action.add(action)
            action.id = id as number
            return action
        })
    }

    async update(action: Action, opt: IUpdateActionOption): Promise<Action> {
        return this.db.transaction('rw', this.db.action, async () => {
            if (opt.idx !== undefined) {
                let actions: Action[]
                if (action.idx < opt.idx) {
                    actions = await this.db.action.where('idx').between(action.idx, opt.idx).toArray()
                    actions.forEach((a) => a.idx--)
                } else {
                    actions = await this.db.action.where('idx').between(opt.idx, action.idx).toArray()
                    actions.forEach((a) => a.idx++)
                }
                await this.db.action.bulkPut(actions)
            }
            const now = new Date().valueOf().toString()
            const newAction = {
                ...action,
                ...opt,
                updatedAt: now,
            }
            // Use put() instead of update() so that undefined values properly
            // clear fields (Dexie's update() silently ignores undefined properties)
            await this.db.action.put(newAction)
            return newAction
        })
    }

    async bulkPut(actions: Action[]): Promise<void> {
        await this.db.action.bulkPut(actions)
    }

    async get(id: number): Promise<Action | undefined> {
        return await this.db.action.get(id)
    }

    async getByMode(mode: string): Promise<Action | undefined> {
        return await this.db.action.where('mode').equals(mode).first()
    }

    async delete(id: number): Promise<void> {
        return this.db.transaction('rw', this.db.action, async () => {
            const action = await this.db.action.get(id)
            if (!action) {
                return
            }
            if (action.mode) {
                return
            }
            const actions = await this.db.action.where('idx').above(action.idx).toArray()
            actions.forEach((a) => a.idx--)
            await this.db.action.bulkPut(actions)
            return await this.db.action.delete(id)
        })
    }

    /** Seed missing actions in the same transaction as the first read. */
    async list(): Promise<Action[]> {
        return this.db.transaction('rw', this.db.action, async () => {
            const actions = await this.db.action.orderBy('idx').toArray()
            const missing = builtinActionModes.filter((mode) => !actions.some((action) => action.mode === mode.mode))
            if (!missing.length) return actions
            const now = String(Date.now())
            const start = (actions[actions.length - 1]?.idx ?? -1) + 1
            await this.db.action.bulkAdd(
                missing.map((action, i) => ({
                    ...action,
                    idx: start + i,
                    createdAt: now,
                    updatedAt: now,
                }))
            )
            return this.db.action.orderBy('idx').toArray()
        })
    }

    async count(): Promise<number> {
        return await this.db.action.count()
    }
}

export const actionService = new ActionService()
