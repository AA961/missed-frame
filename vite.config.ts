import { fileURLToPath, URL } from 'node:url'
import vue from '@vitejs/plugin-vue'
import { viteSingleFile } from 'vite-plugin-singlefile'
import { defineConfig } from 'vitest/config'
import { pwa } from './build/pwa.ts'

// `--mode single` packs the whole app into one HTML file that opens with a double click.
export default defineConfig(({ mode }) => {
  const isSingleFile = mode === 'single'
  return {
    base: './',
    assetsInclude: ['**/*.bin'],
    plugins: isSingleFile ? [vue(), viteSingleFile()] : [vue(), pwa()],
    resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
    define: { __SINGLE_FILE__: JSON.stringify(isSingleFile) },
    publicDir: isSingleFile ? false : 'public',
    build: { outDir: isSingleFile ? 'dist-single' : 'dist', target: 'es2022', chunkSizeWarningLimit: 1200 },
    test: { include: ['tests/**/*.test.ts'], environment: 'node' },
  }
})
