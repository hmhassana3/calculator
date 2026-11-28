import { defineConfig, loadEnv, type Plugin } from 'vite'
import { readdirSync, readFileSync, statSync, writeFileSync, existsSync } from 'node:fs'
import { join, relative } from 'node:path'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// After the build, list every emitted file into the service worker so the app works
// fully offline immediately after it is installed.
function precachePlugin(): Plugin {
  let outDir = 'dist'
  return {
    name: 'calc-precache',
    apply: 'build',
    configResolved(c) { outDir = c.build.outDir },
    closeBundle() {
      const swPath = join(outDir, 'service-worker.js')
      if (!existsSync(swPath)) return
      const files: string[] = []
      const walk = (d: string) => {
        for (const n of readdirSync(d)) {
          const f = join(d, n)
          if (statSync(f).isDirectory()) walk(f)
          else {
            const rel = relative(outDir, f).split('\\').join('/')
            if (rel !== 'service-worker.js' && !rel.endsWith('.map')) files.push('./' + rel)
          }
        }
      }
      walk(outDir)
      files.sort()
      let hash = 0
      for (const ch of files.join('|') + files.length) hash = (hash * 31 + ch.charCodeAt(0)) | 0
      const build = Date.now().toString(36) + '-' + (hash >>> 0).toString(36)
      let sw = readFileSync(swPath, 'utf8')
      sw = sw.replace(/\/\*BUILD\*\/.*?\/\*END\*\//, `'${build}'`)
      sw = sw.replace(/\/\*PRECACHE\*\/.*?\/\*END\*\//s, JSON.stringify(files))
      writeFileSync(swPath, sw)
    },
  }
}

// https://vite.dev/config/
export default defineConfig(async ({ mode }) => {
  const plugins = [react(), tailwindcss(), precachePlugin()];
  try {
    // @ts-ignore
    const m = await import('./.vite-source-tags.js');
    plugins.push(m.sourceTags());
  } catch {}

  const env = loadEnv(mode, process.cwd(), ['VITE_', 'NEXT_PUBLIC_']);
  const processEnvDefines: Record<string, string> = {};
  for (const [key, value] of Object.entries(env)) {
    processEnvDefines[`process.env.${key}`] = JSON.stringify(value);
  }

  return {
    // Relative base so the build works under https://<user>.github.io/<repo>/
    base: './',
    plugins,
    envPrefix: ['VITE_', 'NEXT_PUBLIC_'],
    define: processEnvDefines,
  };
})
