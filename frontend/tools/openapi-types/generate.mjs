// Regenerates src/api/openapi.d.ts from the backend's OpenAPI contract (docs/api/openapi.json).
// `--check` fails when the committed file is out of date (CI).
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import openapiTS, { astToString } from 'openapi-typescript'

const here = dirname(fileURLToPath(import.meta.url))
const spec = resolve(here, '../../../docs/api/openapi.json')
const out = resolve(here, '../../src/api/openapi.d.ts')

const header =
  '/**\n * Generated from docs/api/openapi.json by tools/openapi-types. Do not edit by hand:\n' +
  ' * run `npm run api:types` after the backend contract changes.\n */\n'
const ast = await openapiTS(JSON.parse(readFileSync(spec, 'utf8')))
const text = header + astToString(ast)

if (process.argv.includes('--check')) {
  let current = ''
  try {
    current = readFileSync(out, 'utf8')
  } catch {
    // missing file: stale
  }
  if (current !== text) {
    console.error('src/api/openapi.d.ts is out of date: run `npm run api:types`.')
    process.exit(1)
  }
  console.log('src/api/openapi.d.ts is up to date.')
} else {
  writeFileSync(out, text)
  console.log(`wrote ${out}`)
}
