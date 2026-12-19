import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { frameworkFontCors } from './scripts/frameworkFontCors.ts';
import { monacoCancellation } from './scripts/monacoCancellation.ts';
import { monacoSanitizer } from './scripts/monacoSanitizer.ts';
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
export default defineConfig({
    plugins: [react(), frameworkFontCors(), monacoCancellation(), monacoSanitizer()],
    root: './src/renderer',
    publicDir: '../../public',
    server: {
        fs: {
            allow: [resolve(__dirname, 'src'), resolve(__dirname, 'node_modules/monaco-editor/esm/vs/base/browser/ui/codicons/codicon')]
        }
    },
    build: {
        outDir: '../../dist',
        rolldownOptions: {
            input: {
                index: resolve(__dirname, 'src/renderer/index.html'),
                canvas: resolve(__dirname, 'src/renderer/canvas.html')
            }
        }
    }
});
