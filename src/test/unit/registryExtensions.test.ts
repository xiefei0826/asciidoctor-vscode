import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { convert, Extensions } from '@asciidoctor/core'
import { registerBuiltInExtensions } from '../../features/asciidoctor/registryExtensions.js'

const KROKI_SERVER_URL = 'http://localhost:8000'
const MERMAID_BLOCK = '[mermaid]\n----\ngraph TD\n  A --> B\n----\n'
const PLANTUML_BLOCK = '[plantuml]\n----\nAlice -> Bob\n----\n'

async function convertWithBuiltInExtensions(
  source: string,
  enableKroki: boolean,
): Promise<string> {
  const registry = Extensions.create()
  registerBuiltInExtensions(registry, {
    enableKroki,
    plantUmlAlt: 'Diagram',
  })
  return String(
    await convert(source, {
      extension_registry: registry,
      safe: 'safe',
      attributes: {
        'kroki-server-url': KROKI_SERVER_URL,
        'kroki-cache': false,
      },
    }),
  )
}

describe('registerBuiltInExtensions', () => {
  test('renders [mermaid] and [plantuml] blocks locally when Kroki is disabled', async () => {
    const html = await convertWithBuiltInExtensions(
      `${MERMAID_BLOCK}\n${PLANTUML_BLOCK}`,
      false,
    )
    assert.match(html, /<img src="data:text\/vnd\.mermaid;base64,[^"]+"/)
    assert.match(html, /<img src="data:text\/vnd\.plantuml;base64,[^"]+"/)
    assert.doesNotMatch(html, /localhost:8000/)
  })

  test('renders [mermaid] and [plantuml] blocks through Kroki when Kroki is enabled', async () => {
    const html = await convertWithBuiltInExtensions(
      `${MERMAID_BLOCK}\n${PLANTUML_BLOCK}`,
      true,
    )
    assert.match(html, /<img src="http:\/\/localhost:8000\/mermaid\//)
    assert.match(html, /<img src="http:\/\/localhost:8000\/plantuml\//)
    assert.doesNotMatch(html, /data:text\/vnd\.(?:mermaid|plantuml)/)
  })
})
