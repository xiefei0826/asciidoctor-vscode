import {
  MERMAID_SOURCE_DATA_URI_PREFIX,
  mermaidClientRenderScript,
} from '../preview/mermaid.js'

// The preview loads Mermaid as a webview resource bundled with the extension;
// an exported HTML file has no such thing, so it needs a URL that works when
// the file is opened directly in a browser — a CDN, matching the bundled
// version (package.json).
const MERMAID_CDN_URL =
  'https://cdn.jsdelivr.net/npm/mermaid@13.0.0/dist/mermaid.esm.min.mjs'
// First-party Mermaid 13 extension plugins and layout engines, resolved with
// jsDelivr's `+esm` endpoint so their bare imports (`@mermaid-js/core`, ...)
// become CDN URLs the browser can load.
const MERMAID_PLUGIN_URLS = {
  math: 'https://cdn.jsdelivr.net/npm/@mermaid-js/plugin-math@13.0.0/+esm',
  icons: 'https://cdn.jsdelivr.net/npm/@mermaid-js/plugin-icons@13.0.0/+esm',
  handDrawn:
    'https://cdn.jsdelivr.net/npm/@mermaid-js/plugin-hand-drawn@13.0.0/+esm',
  htmlLabels:
    'https://cdn.jsdelivr.net/npm/@mermaid-js/plugin-html-labels@13.0.0/+esm',
  interactions:
    'https://cdn.jsdelivr.net/npm/@mermaid-js/plugin-interactions@13.0.0-beta.8/+esm',
  elkLayouts: 'https://cdn.jsdelivr.net/npm/@mermaid-js/layout-elk@13.0.0/+esm',
  gridLayouts:
    'https://cdn.jsdelivr.net/npm/@mermaid-js/layout-grid@13.0.0/+esm',
  tidyTreeLayouts:
    'https://cdn.jsdelivr.net/npm/@mermaid-js/layout-tidy-tree@13.0.0/+esm',
} as const
// Iconify icon packs (icon data), matching the packs bundled for the preview
// (see tasks/mermaid-plugins-entry.mjs).
const ICONIFY_ICONS_CDN_URL = 'https://cdn.jsdelivr.net/npm/@iconify-json/'
const ICON_PACK_VERSIONS = {
  fa6Solid: 'fa6-solid@1.2.4',
  fa6Regular: 'fa6-regular@1.2.4',
  fa6Brands: 'fa6-brands@1.2.6',
  mdi: 'mdi@1.2.3',
} as const

function mermaidExportScript(): string {
  return `<script type="module">
import mermaid from '${MERMAID_CDN_URL}';
import { math } from '${MERMAID_PLUGIN_URLS.math}';
import { icons } from '${MERMAID_PLUGIN_URLS.icons}';
import { handDrawn } from '${MERMAID_PLUGIN_URLS.handDrawn}';
import { htmlLabels } from '${MERMAID_PLUGIN_URLS.htmlLabels}';
import { interactions } from '${MERMAID_PLUGIN_URLS.interactions}';
import elkLayouts from '${MERMAID_PLUGIN_URLS.elkLayouts}';
import gridLayouts from '${MERMAID_PLUGIN_URLS.gridLayouts}';
import tidyTreeLayouts from '${MERMAID_PLUGIN_URLS.tidyTreeLayouts}';
const loadIconPack = (pack) => () => fetch('${ICONIFY_ICONS_CDN_URL}' + pack + '/icons.json').then((response) => response.json());
const loadFaSolid = loadIconPack('${ICON_PACK_VERSIONS.fa6Solid}');
const loadFaRegular = loadIconPack('${ICON_PACK_VERSIONS.fa6Regular}');
const loadFaBrands = loadIconPack('${ICON_PACK_VERSIONS.fa6Brands}');
const loadMdi = loadIconPack('${ICON_PACK_VERSIONS.mdi}');
await mermaid.registerPlugins([math, icons, handDrawn, htmlLabels, interactions]);
mermaid.registerIconPacks([
  { name: 'fa', loader: loadFaSolid },
  { name: 'fas', loader: loadFaSolid },
  { name: 'fad', loader: loadFaSolid },
  { name: 'far', loader: loadFaRegular },
  { name: 'fal', loader: loadFaRegular },
  { name: 'fab', loader: loadFaBrands },
  { name: 'mdi', loader: loadMdi },
]);
mermaid.registerLayoutLoaders([...elkLayouts, ...gridLayouts, ...tidyTreeLayouts]);
mermaid.initialize({ startOnLoad: false, lineHops: 'arc', htmlLabels: true });
${mermaidClientRenderScript()}
renderMermaidImages([document.body]);
</script>`
}

/**
 * Inject the Mermaid rendering script into HTML export output when it
 * contains a `[mermaid]` block, so the diagram — currently a data URI `<img>`
 * that no browser can render, see mermaid.ts — actually shows up when the
 * exported file is opened. No-op when there is no Mermaid block, or when the
 * script has already been injected (idempotent).
 */
export function addMermaidToHtmlExport(html: string): string {
  if (
    !html.includes(MERMAID_SOURCE_DATA_URI_PREFIX) ||
    html.includes(MERMAID_CDN_URL)
  ) {
    return html
  }
  const script = `\n${mermaidExportScript()}\n`
  if (/<\/body>/i.test(html)) {
    return html.replace(/<\/body>/i, `${script}</body>`)
  }
  return `${html}${script}`
}
