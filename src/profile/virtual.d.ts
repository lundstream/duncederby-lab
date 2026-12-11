declare module 'virtual:profile/tokens.css'

declare module 'virtual:profile/sprites' {
  import type { PixelGrid } from './grid.ts'
  const sprites: Record<string, PixelGrid>
  export default sprites
}
