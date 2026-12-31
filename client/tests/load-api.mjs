import { fileURLToPath } from 'node:url'
import { build } from 'vite'

// Compile the actual import graph with a deployment URL, without reading local .env files.
export async function loadApi(module, baseUrl) {
  const entry = fileURLToPath(new URL('../src/api/' + module + '.ts', import.meta.url))
  const result = await build({
    configFile: false,
    envFile: false,
    logLevel: 'silent',
    define: { 'import.meta.env.VITE_API_BASE_URL': JSON.stringify(baseUrl) },
    build: { write: false, lib: { entry, formats: ['es'] } },
  })
  const { output } = Array.isArray(result) ? result[0] : result
  return import('data:text/javascript;base64,' + Buffer.from(output[0].code).toString('base64'))
}
