/** """按需引用当前图标所在的 SVG 分组，兼容已有图标名称。""" */
import { names, pageSize, urls } from 'virtual:material-icons'

export { names }
const index = new Map(names.map((name, i) => [name, i]))

/** Render a single symbol with the surrounding color. */
export function MdIconRegistry({ name, size = 16 }: { name: string; size?: number }) {
    const i = index.get(name)
    if (i === undefined) return null
    const url = urls[Math.floor(i / pageSize)]
    return (
        <svg width={size} height={size} fill='currentColor' aria-hidden='true'>
            <use href={url + '#' + name} />
        </svg>
    )
}
