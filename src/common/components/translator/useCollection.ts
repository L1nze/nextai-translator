/** """仅在查词完成时查询生词本，避免流式输出反复写入。""" */
import { useEffect, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { vocabularyService as words } from '../../services/vocabulary'
import { setSettings } from '../../utils'
import type { View } from '../../hooks/useTranslationTask'

/** Record a new word without removing existing definitions. */
async function collect(view: View) {
    const word = view.input.text.trim()
    const now = String(Date.now())
    await words.putItem({ word, description: view.text, reviewCount: 1, createdAt: now, updatedAt: now })
}

/** Increment the review count once for a completed lookup. */
async function review(view: View, automatic: boolean) {
    const item = await words.getItem(view.input.text.trim())
    if (item) await words.putItem({ ...item, reviewCount: item.reviewCount + 1 })
    else if (automatic) await collect(view)
}

/** Synchronize the star and the auto-collect preference. */
export function useCollection(view: View | undefined, complete: boolean, initial = false) {
    const [automatic, setAutomatic] = useState(initial)
    const word = view?.wordMode ? view.input.text.trim() : ''
    const saved = useLiveQuery(() => (word ? words.isCollected(word) : false), [word]) ?? false
    const last = useRef<View>()
    useEffect(() => {
        if (!view || !word || !complete || last.current === view) return
        last.current = view
        void review(view, automatic).catch(console.error)
    }, [view, word, complete, automatic])
    const toggle = () => {
        if (!view || !word) return
        void (saved ? words.deleteItem(word) : collect(view)).catch(console.error)
    }
    const auto = async () => {
        await setSettings({ autoCollect: !automatic })
        setAutomatic(!automatic)
    }
    return { automatic, saved, toggle, auto }
}
