import type {Connect, Plugin} from 'vite'

// Opaque preview frames need the bundled font files. Keep source files and
// unrelated application assets under the server's normal origin policy.
const allowFrameworkFonts: Connect.NextHandleFunction = (request, response, next) => {
    const pathname = new URL(request.url ?? '/', 'http://localhost').pathname
    if (pathname.startsWith('/frameworks/') && /\.(woff2?|ttf|otf)$/.test(pathname)) {
        response.setHeader('Access-Control-Allow-Origin', '*')
    }
    next()
}

export function frameworkFontCors(): Plugin {
    return {
        name: 'framework-font-cors',
        configureServer(server) {
            server.middlewares.use(allowFrameworkFonts)
        },
        configurePreviewServer(server) {
            server.middlewares.use(allowFrameworkFonts)
        }
    }
}
