/**
 * Renders a contact sheet of pixel-art grids for review:
 *   node --experimental-strip-types scripts/picture-sheet.ts <module> <export> <out.png> [scale]
 * <module> exports a Record<day, Array<{ grid }>> (or a plain array). Tiles sit on the card colour.
 */
import { writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { hexToRgb } from '../src/profile/color.ts'
import { type PixelGrid, renderRgba } from '../src/profile/grid.ts'
import { CHALKBOARD } from '../src/profile/palettes.ts'

const require = createRequire(import.meta.url)
const { PNG } = require('pngjs') as typeof import('pngjs')

const [modulePath, exportName, out, scaleText = '6'] = process.argv.slice(2)
if (!modulePath || !exportName || !out) {
  console.error('usage: picture-sheet.ts <module> <export> <out.png> [scale]')
  process.exit(2)
}
const mod = (await import(pathToFileURL(resolve(modulePath)).href)) as Record<string, unknown>
const source = mod[exportName] as Record<string, Array<{ grid: PixelGrid }>> | Array<{ grid: PixelGrid }>
const rows: Array<Array<{ grid: PixelGrid }>> = Array.isArray(source) ? [source] : Object.values(source)
const scale = Number(scaleText)
const tile = 24 * scale + 4 * scale
const width = Math.max(...rows.map((r) => r.length)) * tile + 2 * scale
const height = rows.length * tile + 2 * scale
const png = new PNG({ width, height })
const [br, bg, bb] = hexToRgb(CHALKBOARD.colors.bg)
const [sr, sg, sb] = hexToRgb(CHALKBOARD.colors.surface)
for (let i = 0; i < width * height; i++) png.data.set([br, bg, bb, 255], i * 4)
rows.forEach((row, ry) => {
  row.forEach(({ grid }, rx) => {
    const ox = 2 * scale + rx * tile
    const oy = 2 * scale + ry * tile
    for (let y = 0; y < tile - 2 * scale; y++) for (let x = 0; x < tile - 2 * scale; x++) png.data.set([sr, sg, sb, 255], ((oy + y) * width + ox + x) * 4)
    const rgba = renderRgba(grid)
    const px = ox + scale
    const py = oy + scale
    for (let y = 0; y < grid.height * scale; y++) {
      for (let x = 0; x < grid.width * scale; x++) {
        const i = (Math.floor(y / scale) * grid.width + Math.floor(x / scale)) * 4
        if (rgba[i + 3] === 0) continue
        png.data.set([rgba[i]!, rgba[i + 1]!, rgba[i + 2]!, 255], ((py + y) * width + px + x) * 4)
      }
    }
  })
})
writeFileSync(out, PNG.sync.write(png))
console.log(`wrote ${out} (${width} x ${height})`)
