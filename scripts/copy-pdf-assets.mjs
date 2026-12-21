import { cpSync, mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const source = dirname(fileURLToPath(import.meta.resolve('pdfjs-dist/package.json')))
const target = fileURLToPath(new URL('../public/pdfjs/', import.meta.url))

mkdirSync(target, { recursive: true })
for (const name of [
  'cmaps',
  'standard_fonts',
  'wasm',
  'iccs',
  'LICENSE',
]) {
  cpSync(join(source, name), join(target, name), { recursive: true })
}
