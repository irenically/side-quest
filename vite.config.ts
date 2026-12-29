import { createHash } from 'node:crypto'
import { readdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwind from '@tailwindcss/vite'

function offlineAssets(): Plugin {
  let base: string
  let output: string
  let assetDir: string
  return {
    name: 'side-quest-offline-assets',
    apply: 'build',
    configResolved(config) {
      base = config.base
      output = resolve(config.root, config.build.outDir)
      assetDir = config.build.assetsDir
    },
    async closeBundle() {
      const files = (await readdir(resolve(output, assetDir), { recursive: true })).sort()
      const assets = files.filter((file) => /\.(js|css|woff2)$/.test(file)).map((file) => base + assetDir + '/' + file)
      const revision = createHash('sha256').update(JSON.stringify(assets)).digest('hex').slice(0, 12)
      await writeFile(resolve(output, 'sw-assets.js'), 'self.SIDE_QUEST_ASSETS = ' + JSON.stringify({ revision, assets }))
    },
  }
}
export default defineConfig({
  plugins: [react(), tailwind(), offlineAssets()],
  resolve: { dedupe: ['react', 'react-dom', '@emotion/react', '@emotion/styled', '@emotion/cache'] },
  build: {
    rollupOptions: { output: { manualChunks: (id) => (id.includes('maplibre-gl') ? 'map' : undefined) } },
  },
})
