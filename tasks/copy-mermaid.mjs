// Copy the Mermaid renderer and its external ELK layout add-on into media/.
// Implemented in Node (rather than `cp`/`mkdir -p` shell commands) so it works
// on Windows, where cmd.exe resolves `mkdir`/`rm` to shell builtins that do not
// understand the `-p`/`-rf` flags.
import { cpSync, mkdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import * as esbuild from 'esbuild'

const nodeModules = join(process.cwd(), 'node_modules')
const media = join(process.cwd(), 'media')

// The preview imports the ESM entry (`mermaid.esm.min.mjs`) and the `.mjs`
// chunks it lazily loads; that is all that runs at runtime. TypeScript
// declarations, source maps, the unused UMD builds (`mermaid.js`,
// `mermaid.min.js`) and READMEs are dev artifacts — ~63 MB for Mermaid alone —
// so keep them out of `media/` and the packaged VSIX.
function keep(src) {
  return (
    !src.endsWith('.d.ts') &&
    !src.endsWith('.map') &&
    !src.endsWith('.md') &&
    !/[/\\]mermaid(\.min)?\.js$/.test(src)
  )
}

function copy(src, dest) {
  rmSync(dest, { recursive: true, force: true })
  cpSync(src, dest, { recursive: true, filter: keep })
}

// Full Mermaid bundle (lazy-loads its own diagram chunks, including the
// built-in ZenUML diagram since Mermaid 13).
copy(join(nodeModules, 'mermaid'), join(media, 'mermaid'))

// External add-on: the ELK layout engine. Unlike Mermaid 11, the v13 package
// no longer ships a pre-bundled browser entry: it imports `@mermaid-js/core`
// and `elkjs` with bare specifiers, which the webview cannot resolve. Bundle
// it here into a single self-contained ESM module, matching the entry the
// preview imports.
const elkEntry = join(
  nodeModules,
  '@mermaid-js',
  'layout-elk',
  'dist',
  'index.js',
)
const elkDest = join(media, '@mermaid-js', 'layout-elk', 'dist')
rmSync(join(media, '@mermaid-js', 'layout-elk'), {
  recursive: true,
  force: true,
})
mkdirSync(elkDest, { recursive: true })
await esbuild.build({
  entryPoints: [elkEntry],
  outfile: join(elkDest, 'mermaid-layout-elk.esm.min.mjs'),
  bundle: true,
  format: 'esm',
  platform: 'browser',
  minify: true,
})
