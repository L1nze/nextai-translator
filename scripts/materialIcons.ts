/** """将 Material 图标按名称排序后分成 SVG 文件，按需加载。""" */
import { createRequire } from 'node:module'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import type { IconType } from 'react-icons'
import type { Plugin } from 'vite'

const id = 'virtual:material-icons'
const pageSize = 96

/** Load the installed Material set only in the build process. */
function registry() {
    const icons: Record<string, IconType> = createRequire(import.meta.url)('react-icons/md')
    const names = Object.keys(icons)
        .filter((name) => name.startsWith('Md'))
        .sort()
    const pages = Array.from({ length: Math.ceil(names.length / pageSize) }, (_, index) => {
        const group = names.slice(index * pageSize, (index + 1) * pageSize)
        const symbols = group.map((name) => symbol(name, icons[name])).join('')
        return '<svg xmlns="http://www.w3.org/2000/svg">' + symbols + '</svg>'
    })
    return { names, pages }
}

/** Keep the original viewBox and all paths from react-icons/md (Apache 2.0). */
function symbol(name: string, icon: IconType) {
    const svg = renderToStaticMarkup(createElement(icon))
    const viewBox = svg.match(/viewBox="[^"]+"/)?.[0] ?? 'viewBox="0 0 24 24"'
    return svg.replace(/^<svg[^>]*>/, '<symbol id="' + name + '" ' + viewBox + '>').replace('</svg>', '</symbol>')
}

/** Use identical indexes in development and production. */
export function materialIcons(): Plugin {
    let data: ReturnType<typeof registry> | undefined
    let dev = false
    return {
        name: 'material-icons',
        resolveId: (name) => (name === id ? '\0' + id : null),
        configureServer(server) {
            dev = true
            server.middlewares.use('/material-icons', (req, res, next) => {
                const index = req.url?.match(/^\/(\d+)\.svg$/)?.[1]
                const svg = index && data?.pages[Number(index)]
                if (!svg) return next()
                res.setHeader('Content-Type', 'image/svg+xml')
                res.end(svg)
            })
        },
        load(name) {
            if (name !== '\0' + id) return
            data ??= registry()
            const urls = data.pages.map((source, i) => {
                if (dev) return JSON.stringify('/material-icons/' + i + '.svg')
                const ref = this.emitFile({ type: 'asset', name: 'material-' + i + '.svg', source })
                return 'import.meta.ROLLUP_FILE_URL_' + ref
            })
            return (
                'export const names=' +
                JSON.stringify(data.names) +
                ', pageSize=' +
                pageSize +
                ', urls=[' +
                urls.join(',') +
                ']'
            )
        },
    }
}
