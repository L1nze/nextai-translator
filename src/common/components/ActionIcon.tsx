import { Suspense, createElement, lazy, type ReactNode } from 'react'
import type { IconType } from 'react-icons'
import { MdOutlineGTranslate, MdPalette, MdOutlineSummarize, MdOutlineAnalytics, MdCode } from './local-md-icons'

// Built-in actions do not need the custom icon index.
const builtinActionIcons: Record<string, IconType> = {
    MdOutlineGTranslate,
    MdPalette,
    MdOutlineSummarize,
    MdOutlineAnalytics,
    MdCode,
}

const MdIcon = lazy(() => import('./md-icon-registry').then((m) => ({ default: m.MdIconRegistry })))

export function ActionIcon({ name, size }: { name?: string; size?: number }): ReactNode {
    if (!name) {
        return null
    }
    const builtinIcon = builtinActionIcons[name]
    if (builtinIcon) {
        return createElement(builtinIcon, { size })
    }
    return (
        <Suspense fallback={<span style={{ display: 'inline-block', width: size, height: size }} />}>
            <MdIcon name={name} size={size} />
        </Suspense>
    )
}
