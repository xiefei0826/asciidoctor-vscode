import assert from 'node:assert/strict'
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import * as os from 'node:os'
import * as path from 'node:path'
import { describe, test } from 'node:test'
import { handDrawn } from '@mermaid-js/plugin-hand-drawn'
import { math } from '@mermaid-js/plugin-math'
import mermaid from 'mermaid'
import {
  findMermaidBlocks,
  type MermaidRenderer,
  mermaidImageBlock,
  normalizeSvgForPdf,
  preRenderMermaidBlocksWith,
  resolvePdfFontFamily,
} from '../../features/asciidoctor/mermaidPdf.js'

const fakeRenderer: MermaidRenderer = {
  initialize() {
    // noop
  },
  async render(_id: string, source: string) {
    return { svg: `<svg><text>${source}</text></svg>` }
  },
}

describe('findMermaidBlocks', () => {
  test('finds a [mermaid] block and its source', () => {
    const blocks = findMermaidBlocks(
      '[mermaid]\n----\ngraph TD\n  A --> B\n----',
    )
    assert.equal(blocks.length, 1)
    assert.equal(blocks[0].source, 'graph TD\n  A --> B\n')
    assert.equal(blocks[0].attributes, '')
    assert.equal(blocks[0].metadata, '')
  })

  test('finds a [mermaid] literal block delimited with dots', () => {
    const blocks = findMermaidBlocks(
      '[mermaid]\n....\nsequenceDiagram\n  Alice->>Bob: Hi\n....',
    )
    assert.equal(blocks.length, 1)
    assert.equal(blocks[0].source, 'sequenceDiagram\n  Alice->>Bob: Hi\n')
  })

  test('keeps the id, roles and attributes after mermaid', () => {
    const suffixed = findMermaidBlocks(
      '[mermaid#flow.overview]\n----\ngraph TD\n  A --> B\n----',
    )
    assert.equal(suffixed[0].attributes, '#flow.overview')
    const attributed = findMermaidBlocks(
      '[mermaid,id=flow,role=wide,link=https://example.org]\n----\ngraph TD\n  A --> B\n----',
    )
    assert.equal(
      attributed[0].attributes,
      ',id=flow,role=wide,link=https://example.org',
    )
  })

  test('keeps the block metadata lines between the attribute list and the delimiter', () => {
    const blocks = findMermaidBlocks(
      '[mermaid]\n.My Diagram\n[caption="Diagram: "]\n----\ngraph TD\n  A --> B\n----',
    )
    assert.equal(blocks.length, 1)
    assert.equal(blocks[0].metadata, '.My Diagram\n[caption="Diagram: "]\n')
    assert.equal(blocks[0].source, 'graph TD\n  A --> B\n')
  })

  test('handles Windows line endings', () => {
    const blocks = findMermaidBlocks(
      '[mermaid]\r\n----\r\ngraph TD\r\n  A --> B\r\n----\r\n',
    )
    assert.equal(blocks.length, 1)
    assert.equal(blocks[0].source, 'graph TD\r\n  A --> B\r\n')
  })

  test('ignores other blocks and styles merely starting with mermaid', () => {
    assert.deepEqual(
      findMermaidBlocks('[mermaidish]\n----\ngraph TD\n----'),
      [],
    )
    assert.deepEqual(findMermaidBlocks('----\nplain listing\n----'), [])
    assert.deepEqual(
      findMermaidBlocks('[plantuml]\n----\nAlice -> Bob\n----'),
      [],
    )
  })
})

describe('mermaidImageBlock', () => {
  test('replaces the block with an image block and a default alt text', () => {
    const [block] = findMermaidBlocks('[mermaid]\n----\ngraph TD\n----')
    assert.equal(
      mermaidImageBlock(block, 'C:/tmp/diagram.svg'),
      'image::C:/tmp/diagram.svg[alt="Mermaid diagram"]',
    )
  })

  test('keeps the title as alt text and the block attributes', () => {
    const [block] = findMermaidBlocks(
      '[mermaid,id=flow,role=wide]\n.Login flow\n----\ngraph TD\n----',
    )
    assert.equal(
      mermaidImageBlock(block, 'C:/tmp/diagram.svg'),
      '.Login flow\n[id=flow,role=wide]\nimage::C:/tmp/diagram.svg[alt="Login flow"]',
    )
  })

  test('keeps the id and roles of a suffixed style', () => {
    const [block] = findMermaidBlocks(
      '[mermaid#diagram.overview]\n----\ngraph TD\n----',
    )
    assert.equal(
      mermaidImageBlock(block, 'C:/tmp/diagram.svg'),
      '[#diagram.overview]\nimage::C:/tmp/diagram.svg[alt="Mermaid diagram"]',
    )
  })
})

describe('normalizeSvgForPdf', () => {
  test('resolves Mermaid 13 CSS variables and sets the PDF font family', () => {
    const svg = `<svg style="max-width:100px;--_ff:var(--_font);--_fs:14px" font-family="var(--_ff)" font-size="var(--_fs)"><g fill="var(--_nt)" stroke="var(--_l)"/></svg>`
    const normalized = normalizeSvgForPdf(svg, 'Microsoft YaHei, sans-serif')
    assert.equal(normalized.includes('var('), false)
    assert.equal(normalized.includes('--_'), false)
    assert.match(normalized, /font-family="Microsoft YaHei, sans-serif"/)
    assert.match(normalized, /font-size="14px"/)
    assert.match(normalized, /fill="#1f2020"/)
  })

  test('keeps non-variable styles on the root element', () => {
    const svg = '<svg style="max-width:100px" font-size="14px"></svg>'
    assert.equal(normalizeSvgForPdf(svg), svg)
  })
})

describe('resolvePdfFontFamily', () => {
  test('reads the font family from the active PDF theme', () => {
    const directory = mkdtempSync(
      path.join(os.tmpdir(), 'asciidoctor-pdf-theme-'),
    )
    try {
      const themePath = path.join(directory, 'theme.yml')
      writeFileSync(
        themePath,
        'extends: default\nfont:\n  catalog:\n    Microsoft YaHei:\n      normal: C:/Windows/Fonts/msyh.ttc\n  fallbacks:\n    - Microsoft YaHei\nbase:\n  font_family: Microsoft YaHei\n',
      )
      const family = resolvePdfFontFamily(
        ['-a', `pdf-theme=${themePath}`],
        directory,
      )
      assert.ok(family.startsWith('Microsoft YaHei, '))
    } finally {
      rmSync(directory, { recursive: true, force: true })
    }
  })

  test('falls back to built-in defaults for built-in theme names', () => {
    const family = resolvePdfFontFamily(['-a', 'pdf-theme=default'], '/tmp')
    assert.match(family, /Microsoft YaHei/)
  })
})

describe('preRenderMermaidBlocksWith', () => {
  test('replaces the blocks with images of the rendered SVGs and cleans up', async () => {
    const rendered = await preRenderMermaidBlocksWith(
      fakeRenderer,
      'Before\n\n[mermaid]\n----\ngraph TD\n  A --> B\n----\n\nAfter',
    )
    try {
      const match = rendered.text.match(
        /image::([^[]+)\[alt="Mermaid diagram"\]/,
      )
      assert.ok(match, `expected an image block in: ${rendered.text}`)
      assert.ok(rendered.text.startsWith('Before\n\n'))
      assert.ok(rendered.text.endsWith('\n\nAfter'))
      assert.equal(
        readFileSync(match![1], 'utf8'),
        '<svg><text>graph TD\n  A --> B\n</text></svg>',
      )
    } finally {
      rendered.cleanup()
    }
    const match = rendered.text.match(/image::([^[]+)\[alt=/)
    assert.equal(existsSync(match![1]), false)
  })

  test('leaves a block that cannot be rendered and warns', async () => {
    const warnings: string[] = []
    const failingRenderer: MermaidRenderer = {
      initialize() {
        // noop
      },
      async render() {
        throw new Error('syntax error')
      },
    }
    const source = '[mermaid]\n----\ngraph TD\n  A -->\n----'
    const rendered = await preRenderMermaidBlocksWith(
      failingRenderer,
      source,
      (message) => warnings.push(message),
    )
    rendered.cleanup()
    assert.equal(rendered.text, source)
    assert.equal(warnings.length, 1)
    assert.match(warnings[0], /syntax error/)
  })

  test('leaves a document without Mermaid blocks untouched', async () => {
    const source = '= Doc\n\nSome text.'
    const rendered = await preRenderMermaidBlocksWith(fakeRenderer, source)
    assert.equal(rendered.text, source)
    rendered.cleanup()
  })

  test('renders with the bundled Mermaid 13 without a browser DOM', async () => {
    mermaid.initialize({ startOnLoad: false, lineHops: 'arc' })
    const rendered = await preRenderMermaidBlocksWith(
      mermaid as unknown as MermaidRenderer,
      '[mermaid]\n----\ngraph TD\n  A --> B\n----',
    )
    try {
      const match = rendered.text.match(/image::([^[]+)\[alt=/)
      assert.ok(match, `expected an image block in: ${rendered.text}`)
      const svg = readFileSync(match![1], 'utf8')
      assert.match(svg, /<svg/)
      assert.match(svg, /data-mermaid-version="13\./)
      assert.equal(svg.includes('var(--_'), false)
      assert.match(svg, /font-size="14px"/)
      assert.match(svg, /font-family="Microsoft YaHei/)
    } finally {
      rendered.cleanup()
    }
  })

  test('renders hand-drawn and math diagrams with the Mermaid 13 plugins', async () => {
    mermaid.initialize({ startOnLoad: false, lineHops: 'arc' })
    const renderer = mermaid as unknown as MermaidRenderer
    await renderer.registerPlugins?.([handDrawn, math])
    const rendered = await preRenderMermaidBlocksWith(
      renderer,
      '[mermaid]\n----\n---\nconfig:\n  look: handDrawn\n---\nflowchart TD\n  A["$$x^2$$"] --> B[End]\n----',
    )
    try {
      const match = rendered.text.match(/image::([^[]+)\[alt=/)
      assert.ok(match, `expected an image block in: ${rendered.text}`)
      const svg = readFileSync(match![1], 'utf8')
      assert.match(svg, /data-mermaid-version="13\./)
      assert.equal(svg.includes('$$'), false)
      assert.ok(
        (svg.match(/<path/g) ?? []).length > 2,
        'expected the hand-drawn outlines and the math glyph paths',
      )
    } finally {
      rendered.cleanup()
    }
  })
})
