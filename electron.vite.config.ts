import {defineConfig} from 'electron-vite'
import react from '@vitejs/plugin-react'
import {resolve} from 'path'
import {frameworkFontCors} from './scripts/frameworkFontCors.ts'
import {monacoCancellation} from './scripts/monacoCancellation.ts'
import {monacoSanitizer} from './scripts/monacoSanitizer.ts'

export default defineConfig({
  main: {},
  preload: {},
  renderer: {
    root: 'src/renderer',
    publicDir: resolve(__dirname, 'public'),
    build: {
      copyPublicDir: true,
      rolldownOptions: {
        input: {
          index: resolve(__dirname, 'src/renderer/index.html'),
          canvas: resolve(__dirname, 'src/renderer/canvas.html')
        }
      }
    },
    plugins: [react(), frameworkFontCors(), monacoCancellation(), monacoSanitizer()],
    server: {
      host: process.env.HTML_EDITOR_DEV_HOST || undefined,
      port: process.env.HTML_EDITOR_DEV_PORT ? Number(process.env.HTML_EDITOR_DEV_PORT) : undefined
    }
  }
})
