import { createHash } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import type { Plugin } from 'vite'

const HEAD = `<link rel="manifest" href="./manifest.webmanifest" />
    <link rel="apple-touch-icon" href="./icons/192.png" />`

const publicFiles = (folder: string): string[] =>
  readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => `${entry.parentPath}/${entry.name}`.slice(folder.length + 1).replaceAll('\\', '/'))

/** Writes a service worker that knows the exact files of this build, so the app opens without a network. */
export const pwa = (): Plugin => ({
  name: 'execution-lab-pwa',
  apply: 'build',
  transformIndexHtml: (html) => html.replace('<!-- pwa -->', HEAD),
  generateBundle: {
    order: 'post',
    handler(_options, bundle) {
      const files = ['./', ...Object.keys(bundle).filter((name) => name !== 'index.html'), ...publicFiles('public')]
      const hash = createHash('sha256')
      for (const item of Object.values(bundle)) hash.update(item.type === 'chunk' ? item.code : item.source)
      const source = readFileSync('build/serviceWorker.js', 'utf8')
        .replace('__VERSION__', hash.digest('hex').slice(0, 12))
        .replace('__FILES__', JSON.stringify(files))
      this.emitFile({ type: 'asset', fileName: 'sw.js', source })
    },
  },
})
