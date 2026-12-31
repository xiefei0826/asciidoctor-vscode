// Entry bundled by `tasks/copy-mermaid.mjs` into
// `media/@mermaid-js/mermaid-plugins/`. Exports the first-party Mermaid 13
// extension plugins, the extra layout engines and the icon packs-registered
// before rendering in the preview, HTML export and PDF export, so Mermaid
// features of earlier versions (math, icons, HTML labels, hand-drawn look,
// interactions, ELK/grid/tidy-tree layouts) keep working with Mermaid 13.

export { default as gridLayouts } from '@mermaid-js/layout-grid'
export { default as tidyTreeLayouts } from '@mermaid-js/layout-tidy-tree'
export { handDrawn } from '@mermaid-js/plugin-hand-drawn'
export { htmlLabels } from '@mermaid-js/plugin-html-labels'
export { icons } from '@mermaid-js/plugin-icons'
export { interactions } from '@mermaid-js/plugin-interactions'
export { math } from '@mermaid-js/plugin-math'

// Icon packs (Iconify JSON) are loaded lazily, only when a diagram names an
// icon of the pack: `fa:fa-car` uses the `fa` pack, `fas:fa-...` `fas`, and so
// on; the `mdi` prefix uses Material Design Icons.
const loadFaSolid = () =>
  import('@iconify-json/fa6-solid/icons.json').then((module) => module.default)
const loadFaRegular = () =>
  import('@iconify-json/fa6-regular/icons.json').then(
    (module) => module.default,
  )
const loadFaBrands = () =>
  import('@iconify-json/fa6-brands/icons.json').then((module) => module.default)
const loadMdi = () =>
  import('@iconify-json/mdi/icons.json').then((module) => module.default)

export const iconPacks = [
  { name: 'fa', loader: loadFaSolid },
  { name: 'fas', loader: loadFaSolid },
  { name: 'fad', loader: loadFaSolid },
  { name: 'far', loader: loadFaRegular },
  { name: 'fal', loader: loadFaRegular },
  { name: 'fab', loader: loadFaBrands },
  { name: 'mdi', loader: loadMdi },
]
