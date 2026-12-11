/**
 * Pixel art on canvases, exactly: one virtual pixel is always a whole square of device pixels,
 * never smoothed, never smaller than one CSS pixel.
 */
import sprites from 'virtual:profile/sprites'
import { renderRgba, scaled, type PixelGrid } from '../../profile/grid.ts'

/** Device pixels per virtual pixel for a wanted CSS scale: whole, and at least one CSS pixel. */
export function deviceScale(cssScale: number, dpr: number): number {
  return Math.max(Math.ceil(dpr - 1e-9), Math.round(cssScale * dpr))
}

/** Draws a grid into a new canvas at a whole-number scale. Decorative unless a label is given. */
export function pixelCanvas(grid: PixelGrid, cssScale: number, label?: string): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.className = 'pixel-art'
  drawInto(canvas, grid, cssScale)
  if (label) {
    canvas.setAttribute('role', 'img')
    canvas.setAttribute('aria-label', label)
  } else {
    canvas.setAttribute('aria-hidden', 'true')
  }
  return canvas
}

/** Redraws a canvas with another grid (same rules as pixelCanvas). */
export function drawInto(canvas: HTMLCanvasElement, grid: PixelGrid, cssScale: number): void {
  const dpr = window.devicePixelRatio || 1
  const device = deviceScale(cssScale, dpr)
  const big = scaled(grid, device)
  canvas.width = big.width
  canvas.height = big.height
  canvas.style.width = `${big.width / dpr}px`
  canvas.style.height = `${big.height / dpr}px`
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.imageSmoothingEnabled = false
  ctx.putImageData(new ImageData(renderRgba(big), big.width, big.height), 0, 0)
}

/** A finished sprite from assets/sprites/, converted at build time. */
export function sprite(id: string): PixelGrid {
  const grid = sprites[id]
  if (!grid) throw new Error(`No sprite "${id}" in assets/sprites/`)
  return grid
}

/** The Judge, part of the recurring cast. */
export function judgeCanvas(cssScale: number): HTMLCanvasElement {
  return pixelCanvas(sprite('judge'), cssScale, 'The Judge')
}
