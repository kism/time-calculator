import { readFileSync } from 'node:fs'
import { cloudflare } from '@cloudflare/vite-plugin'
import { defineConfig } from 'vite'

// The footer's library versions, from what's installed, and their release dates from the npm registry. Tests skip the
// fetch; a build without network still works, just without dates
async function libraries(fetchDates: boolean) {
  return Promise.all(
    ['chrono-node', 'luxon'].map(async (name) => {
      const { version } = JSON.parse(readFileSync(`node_modules/${name}/package.json`, 'utf8'))
      let date = ''
      if (fetchDates) {
        try {
          const res = await fetch(`https://registry.npmjs.org/${name}`, { signal: AbortSignal.timeout(10_000) })
          date = ((await res.json()).time?.[version] ?? '').slice(0, 10)
        } catch {}
      }
      return { name, version, date }
    }),
  )
}

export default defineConfig(async ({ mode }) => ({
  // three.js, in the PS2 clock theme's own lazy chunk, is over Vite's 500 kB warning on its own
  build: { chunkSizeWarningLimit: 600 },
  define: { __LIBRARIES__: JSON.stringify(await libraries(mode !== 'test')) },
  // Vitest runs tests in Node; the plugin would start a second dev server and refuse
  plugins: process.env.VITEST ? [] : [cloudflare()],
}))
