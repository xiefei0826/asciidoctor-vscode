// Copy the bundled static assets (fonts, Font Awesome, Highlight.js) into media/.
//
// Implemented in Node (rather than `cp`/`cp -r` shell commands) so it works on
// Windows, where cmd.exe and PowerShell do not provide `cp`, matching
// tasks/copy-mermaid.mjs.
import { cpSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'

const nodeModules = join(process.cwd(), 'node_modules')
const media = join(process.cwd(), 'media')

function copyFonts(pkg, files) {
  const srcDir = join(nodeModules, pkg, 'files')
  const destDir = join(media, 'fonts')
  mkdirSync(destDir, { recursive: true })
  for (const file of files) {
    cpSync(join(srcDir, file), join(destDir, file))
  }
}

const targets = {
  'fonts:noto-serif': () =>
    copyFonts('@fontsource/noto-serif', [
      'noto-serif-all-400-italic.woff',
      'noto-serif-all-400-normal.woff',
      'noto-serif-all-700-normal.woff',
      'noto-serif-all-700-italic.woff',
    ]),
  'fonts:open-sans': () =>
    copyFonts('@fontsource/open-sans', [
      'open-sans-latin-variable-full-italic.woff2',
      'open-sans-latin-variable-full-normal.woff2',
    ]),
  'fonts:roboto': () =>
    copyFonts('@fontsource/roboto', [
      'roboto-latin-400-normal.woff2',
      'roboto-latin-400-italic.woff2',
      'roboto-latin-500-normal.woff2',
      'roboto-latin-500-italic.woff2',
    ]),
  'fonts:roboto-mono': () =>
    copyFonts('@fontsource/roboto-mono', [
      'roboto-mono-latin-variable-wghtOnly-italic.woff2',
      'roboto-mono-latin-variable-wghtOnly-normal.woff2',
    ]),
  'font-awesome': () => {
    const srcDir = join(nodeModules, 'font-awesome')
    const destDir = join(media, 'font-awesome')
    mkdirSync(destDir, { recursive: true })
    for (const dir of ['fonts', 'css']) {
      cpSync(join(srcDir, dir), join(destDir, dir), { recursive: true })
    }
  },
  highlightjs: () => {
    const srcDir = join(nodeModules, '@highlightjs', 'cdn-assets')
    const destDir = join(media, 'highlightjs')
    mkdirSync(destDir, { recursive: true })
    cpSync(join(srcDir, 'highlight.min.js'), join(destDir, 'highlight.min.js'))
    for (const dir of ['languages', 'styles']) {
      cpSync(join(srcDir, dir), join(destDir, dir), { recursive: true })
    }
  },
}

const requested = process.argv.slice(2)
const names =
  requested.length === 0 || requested.includes('all')
    ? Object.keys(targets)
    : requested

for (const name of names) {
  const target = targets[name]
  if (!target) {
    console.error(`Unknown copy-assets target: ${name}`)
    process.exit(1)
  }
  target()
}
