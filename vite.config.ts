import { defineConfig } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'
// Normal build (Vercel): separate, cacheable files. SINGLE=1 builds one self-contained index.html for previews.
const single = process.env.SINGLE === '1'
export default defineConfig({
  plugins: single ? [viteSingleFile()] : [],
  base: './',
  build: single ? { assetsInlineLimit: 100000000 } : { assetsInlineLimit: 4096, chunkSizeWarningLimit: 900 },
})
