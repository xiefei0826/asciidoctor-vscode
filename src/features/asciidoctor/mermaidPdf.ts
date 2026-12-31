// Pre-renders `[mermaid]` blocks to SVG images with the bundled Mermaid 13
// renderer, so that the `asciidoctor-pdf` PDF engine embeds diagrams with the
// same layout as the preview, instead of leaving them to an external toolchain
// such as asciidoctor-diagram, which may run another Mermaid version.
import * as fs from 'node:fs'
import * as os from 'node:os'
import * as path from 'node:path'
import { load } from 'js-yaml'

/** A `[mermaid]` block found in an AsciiDoc source. */
export interface MermaidBlock {
  readonly start: number
  readonly end: number
  /**
   * What follows `mermaid` in the block attribute list, e.g. `#id.role` or
   * `,id=flow,role=wide`.
   */
  readonly attributes: string
  /**
   * The block metadata lines between the attribute list and the delimiter
   * (a block title, other attribute lists).
   */
  readonly metadata: string
  /** The diagram source. */
  readonly source: string
}

// A `[mermaid]` block, with any block title/attribute lines that follow the
// attribute list, up to its delimiter (four or more dashes or dots), then its
// body. The attribute list is only matched when it starts with `mermaid` so
// that a style merely starting with that name (e.g. `[mermaidish]`) is left
// alone.
const MERMAID_BLOCK =
  /^\[mermaid((?:[,.#][^\n\]]*)?)\]\r?\n((?:[.[][^\n]*\r?\n)*?)(-{4,}|\.{4,})[ \t]*\r?\n([\s\S]*?)^\3[ \t]*\r?$/gm

/**
 * Finds the `[mermaid]` blocks of an AsciiDoc source. Deliberately a textual
 * scan: the source is only passed to the external PDF engine, and the blocks
 * are replaced before it ever parses the document.
 */
export function findMermaidBlocks(text: string): MermaidBlock[] {
  return Array.from(text.matchAll(MERMAID_BLOCK), (match) => {
    const start = match.index ?? 0
    return {
      start,
      end: start + match[0].length,
      attributes: match[1] ?? '',
      metadata: match[2] ?? '',
      source: match[4] ?? '',
    }
  })
}

/** The subset of the Mermaid API used to render the diagrams. */
export interface MermaidRenderer {
  initialize(options: {
    startOnLoad: boolean
    lineHops?: boolean | 'arc' | 'gap'
  }): void
  render(id: string, source: string): Promise<{ svg: string }>
  registerPlugins?(plugins: unknown[]): Promise<void> | void
  registerIconPacks?(packs: unknown[]): void
  registerLayoutLoaders?(loaders: unknown[]): void
}

/** The subset of the bundled Mermaid plugins module (see tasks/mermaid-plugins-entry.mjs). */
interface MermaidPluginsModule {
  math?: unknown
  icons?: unknown
  handDrawn?: unknown
  htmlLabels?: unknown
  interactions?: unknown
  gridLayouts?: unknown[]
  tidyTreeLayouts?: unknown[]
  iconPacks?: unknown[]
}

// Fonts that asciidoctor-pdf themes commonly register for CJK text, tried in
// order by prawn-svg when rendering SVG text.
const DEFAULT_PDF_FONT_FAMILY =
  'Microsoft YaHei, Noto Sans CJK SC, Noto Sans SC, PingFang SC, Arial, sans-serif'

// Default values of Mermaid 13's CSS custom properties (declared on the root
// `<svg>` element). asciidoctor-pdf's SVG renderer (prawn-svg) does not resolve
// CSS custom properties: `font-size="var(--_fs)"` becomes 0 and all text
// disappears in the PDF, so they must be inlined as concrete values.
const MERMAID_CSS_VARIABLES: Record<string, string> = {
  '--_ff': DEFAULT_PDF_FONT_FAMILY,
  '--_fs': '14px',
  '--_mb': '#f0f1fe',
  '--_nb': '#6a6fdc',
  '--_pb': '#6a6fdc',
  '--_nt': '#1f2020',
  '--_sw': '2px',
  '--_l': '#1f2240',
  '--_ah': '#1f2240',
  '--_ds': 'none',
}

/**
 * Makes a Mermaid 13 SVG safe for asciidoctor-pdf's SVG renderer by resolving
 * the CSS custom properties it relies on to concrete values, and by choosing a
 * font family that the PDF theme can use for CJK text.
 */
export function normalizeSvgForPdf(
  svg: string,
  fontFamily: string = DEFAULT_PDF_FONT_FAMILY,
): string {
  const variables: Record<string, string> = {
    ...MERMAID_CSS_VARIABLES,
    '--_ff': fontFamily,
  }
  return svg
    .replace(
      /^(<svg\b[^>]*?) style="([^"]*)"/,
      (match, head: string, style: string) =>
        style.includes('--_') ? head : match,
    )
    .replace(
      /var\((--_[a-zA-Z0-9]+)\)/g,
      (match, name: string) => variables[name] ?? match,
    )
}

/**
 * Derives the font family stack for SVG text from the `pdf-theme` argument
 * passed to asciidoctor-pdf, so that CJK labels use a font registered by the
 * active PDF theme (prawn-svg only loads fonts known to Prawn).
 */
export function resolvePdfFontFamily(
  args: readonly string[],
  baseDirectory: string,
): string {
  const themeNames: string[] = []
  for (let i = 0; i < args.length; i++) {
    const match = /^(?:-a\s+)?pdf-theme=(.+)$/.exec(args[i])
    if (match) {
      themeNames.push(match[1].trim())
    }
  }
  const families: string[] = []
  for (const themeName of themeNames) {
    const themePath = path.isAbsolute(themeName)
      ? themeName
      : path.resolve(baseDirectory, themeName)
    try {
      const theme = load(fs.readFileSync(themePath, 'utf8')) as
        | Record<string, unknown>
        | undefined
      const base = theme?.base as Record<string, unknown> | undefined
      const font = theme?.font as Record<string, unknown> | undefined
      const catalog = font?.catalog as Record<string, unknown> | undefined
      if (typeof base?.font_family === 'string') {
        families.push(base.font_family)
      }
      if (catalog) {
        for (const [name, value] of Object.entries(catalog)) {
          if (typeof value === 'object' && value !== null) {
            families.push(name)
          }
        }
      }
      if (Array.isArray(font?.fallbacks)) {
        for (const fallback of font.fallbacks) {
          if (typeof fallback === 'string') {
            families.push(fallback)
          }
        }
      }
    } catch {
      // Built-in theme names and unreadable theme files fall back to defaults.
    }
  }
  return [
    ...new Set([...families, ...DEFAULT_PDF_FONT_FAMILY.split(', ')]),
  ].join(', ')
}

function blockTitle(metadata: string): string | undefined {
  for (const line of metadata.split(/\r?\n/)) {
    const trimmed = line.trimStart()
    if (trimmed.startsWith('.') && !trimmed.startsWith('..')) {
      const title = trimmed.slice(1).trim()
      if (title.length > 0) {
        return title
      }
    }
  }
  return undefined
}

function escapeAttributeValue(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/"/g, '\\"')
}

/**
 * The AsciiDoc image block replacing a Mermaid block. The block title and
 * attributes (id, role, link, width, caption...) are kept, so the figure keeps
 * its caption and attributes.
 */
export function mermaidImageBlock(block: MermaidBlock, target: string): string {
  const suffix = block.attributes
  let attributes = ''
  if (suffix.startsWith(',')) {
    const rest = suffix.slice(1).trim()
    if (rest.length > 0) {
      attributes = `[${rest}]\n`
    }
  } else if (suffix.length > 0) {
    // `[mermaid#id.role]` or `[mermaid.role]`: keep the id/role list as is.
    attributes = `[${suffix}]\n`
  }
  const alt = blockTitle(block.metadata) ?? 'Mermaid diagram'
  return `${block.metadata}${attributes}image::${target}[alt="${escapeAttributeValue(alt)}"]`
}

export interface PreRenderedMermaid {
  /** The document, with each `[mermaid]` block replaced by an image block. */
  readonly text: string
  /** Removes the temporary directory holding the rendered SVG images. */
  cleanup(): void
}

let renderCount = 0

function noCleanup() {
  // noop
}

/**
 * Replaces the `[mermaid]` blocks of an AsciiDoc source with image blocks
 * pointing to SVG files rendered by the given Mermaid instance. A block that
 * cannot be rendered is left untouched (and reported through `warn`), so the
 * rest of the document still converts.
 */
export async function preRenderMermaidBlocksWith(
  mermaid: MermaidRenderer,
  text: string,
  warn?: (message: string) => void,
  fontFamily?: string,
): Promise<PreRenderedMermaid> {
  const blocks = findMermaidBlocks(text)
  if (blocks.length === 0) {
    return { text, cleanup: noCleanup }
  }
  const directory = fs.mkdtempSync(
    path.join(os.tmpdir(), 'asciidoctor-vscode-mermaid-'),
  )
  const cleanup = () => fs.rmSync(directory, { recursive: true, force: true })
  let output = ''
  let cursor = 0
  try {
    for (const block of blocks) {
      output += text.slice(cursor, block.start)
      try {
        const id = `asciidoctor-vscode-mermaid-${renderCount++}`
        const { svg } = await mermaid.render(id, block.source)
        const svgPath = path.join(directory, `diagram-${renderCount}.svg`)
        fs.writeFileSync(svgPath, normalizeSvgForPdf(svg, fontFamily), 'utf8')
        output += mermaidImageBlock(block, svgPath.replace(/\\/g, '/'))
      } catch (e) {
        warn?.(
          `Unable to render a Mermaid diagram with the bundled renderer: ${e}`,
        )
        output += text.slice(block.start, block.end)
      }
      cursor = block.end
    }
    output += text.slice(cursor)
  } catch (e) {
    cleanup()
    throw e
  }
  return { text: output, cleanup }
}

const mermaidLoaders = new Map<string, Promise<MermaidRenderer>>()

interface BundledMermaidOptions {
  /** URL (file: or other) of the bundled Mermaid ESM module. */
  mermaidModuleUrl: string
  /** URL of the bundled Mermaid plugins and extra layout engines. */
  pluginsModuleUrl?: string
  /** URL of the bundled ELK layout engine. */
  elkLayoutModuleUrl?: string
}

function loadBundledMermaid(
  options: BundledMermaidOptions,
): Promise<MermaidRenderer> {
  const key = [
    options.mermaidModuleUrl,
    options.pluginsModuleUrl ?? '',
    options.elkLayoutModuleUrl ?? '',
  ].join('|')
  let loader = mermaidLoaders.get(key)
  if (loader === undefined) {
    loader = (async () => {
      const mermaid = (await import(options.mermaidModuleUrl))
        .default as MermaidRenderer
      const layouts: unknown[] = []
      if (options.elkLayoutModuleUrl) {
        const elk = await import(options.elkLayoutModuleUrl)
        layouts.push(...((elk.default as unknown[]) ?? []))
      }
      if (options.pluginsModuleUrl) {
        const plugins = (await import(
          options.pluginsModuleUrl
        )) as MermaidPluginsModule
        await mermaid.registerPlugins?.(
          [
            plugins.math,
            plugins.icons,
            plugins.handDrawn,
            plugins.htmlLabels,
            plugins.interactions,
          ].filter((plugin) => plugin !== undefined),
        )
        mermaid.registerIconPacks?.(plugins.iconPacks ?? [])
        layouts.push(
          ...(plugins.gridLayouts ?? []),
          ...(plugins.tidyTreeLayouts ?? []),
        )
      }
      if (layouts.length > 0) {
        mermaid.registerLayoutLoaders?.(layouts)
      }
      mermaid.initialize({ startOnLoad: false, lineHops: 'arc' })
      return mermaid
    })()
    mermaidLoaders.set(key, loader)
  }
  return loader
}

/**
 * Pre-renders the `[mermaid]` blocks of an AsciiDoc source with the bundled
 * Mermaid bundle (`media/mermaid/dist/mermaid.esm.min.mjs`), which renders
 * without a browser DOM.
 */
export async function preRenderMermaidBlocks(
  text: string,
  options: {
    /** URL (file: or other) of the bundled Mermaid ESM module. */
    mermaidModuleUrl: string
    /** URL of the bundled Mermaid plugins and extra layout engines. */
    pluginsModuleUrl?: string
    /** URL of the bundled ELK layout engine. */
    elkLayoutModuleUrl?: string
    warn?: (message: string) => void
    /** Font family stack for SVG text; derived from the PDF theme when set. */
    fontFamily?: string
  },
): Promise<PreRenderedMermaid> {
  if (findMermaidBlocks(text).length === 0) {
    return { text, cleanup: noCleanup }
  }
  const mermaid = await loadBundledMermaid(options)
  return preRenderMermaidBlocksWith(
    mermaid,
    text,
    options.warn,
    options.fontFamily,
  )
}
