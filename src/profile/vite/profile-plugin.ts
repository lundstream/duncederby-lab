/**
 * Vite plugin for the graphic profile.
 *
 * - `virtual:profile/tokens.css`: the palette and the type scale as CSS custom properties,
 *   generated from palettes.ts and fonts.ts, so CSS and TypeScript cannot drift apart.
 * - `virtual:profile/sprites`: every PNG in assets/sprites/, converted at build time into a
 *   palette-role grid. A pixel outside the Chalkboard palette stops the build with an error that
 *   names the file, the color and where it is.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join, resolve } from 'node:path'
import type { Plugin } from 'vite'
import type { PixelGrid } from '../grid.ts'
import { gridFromPng, SpritePaletteError, spriteIdFromFileName } from '../png-sprite.ts'
import { buildTokensCss } from '../tokens.ts'

const require = createRequire(import.meta.url)
const { PNG } = require('pngjs') as typeof import('pngjs')

const TOKENS_ID = 'virtual:profile/tokens.css'
const SPRITES_ID = 'virtual:profile/sprites'
export const SPRITE_DIR = 'assets/sprites'

export function loadSprites(root: string): { grids: Record<string, PixelGrid>; files: string[] } {
  const dir = join(root, SPRITE_DIR)
  const grids: Record<string, PixelGrid> = {}
  const files: string[] = []
  if (!existsSync(dir)) return { grids, files }
  for (const name of readdirSync(dir).sort()) {
    if (!name.toLowerCase().endsWith('.png')) continue
    const rel = `${SPRITE_DIR}/${name}`
    const path = join(dir, name)
    files.push(path)
    const id = spriteIdFromFileName(rel)
    let decoded: { width: number; height: number; data: Uint8Array }
    try {
      decoded = PNG.sync.read(readFileSync(path))
    } catch (e) {
      throw new SpritePaletteError(`${rel} is not a readable PNG: ${(e as Error).message}`)
    }
    grids[id] = gridFromPng(rel, decoded)
  }
  return { grids, files }
}

/** JavaScript module source that exports the grids for the browser. */
export function spritesModuleSource(grids: Record<string, PixelGrid>): string {
  const entries = Object.entries(grids).map(
    ([id, g]) => `  ${JSON.stringify(id)}: { width: ${g.width}, height: ${g.height}, data: d(${JSON.stringify(Buffer.from(g.data).toString('base64'))}) },`,
  )
  return [
    '// Generated from assets/sprites/*.png at build time, checked against the Chalkboard palette.',
    'const d = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0))',
    `export default {\n${entries.join('\n')}\n}`,
    '',
  ].join('\n')
}

export function profilePlugin(): Plugin {
  let root = process.cwd()
  return {
    name: 'lab-profile',
    configResolved(config) {
      root = config.root
    },
    buildStart() {
      // Convert up front, so a bad sprite fails the build even if no page imports it.
      loadSprites(root)
    },
    resolveId(id) {
      if (id === TOKENS_ID || id === SPRITES_ID) return `\0${id}`
      return null
    },
    load(id) {
      if (id === `\0${TOKENS_ID}`) return buildTokensCss()
      if (id === `\0${SPRITES_ID}`) {
        const { grids, files } = loadSprites(root)
        for (const f of files) this.addWatchFile(f)
        return spritesModuleSource(grids)
      }
      return null
    },
    configureServer(server) {
      const dir = resolve(root, SPRITE_DIR)
      server.watcher.add(dir)
      server.watcher.on('change', (file) => {
        if (!resolve(file).startsWith(dir)) return
        const mod = server.moduleGraph.getModuleById(`\0${SPRITES_ID}`)
        if (mod) server.moduleGraph.invalidateModule(mod)
        server.ws.send({ type: 'full-reload' })
      })
    },
  }
}
