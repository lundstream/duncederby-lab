/**
 * The Chalkboard palette: exactly 16 colors, one per role. Copied from the landing page's graphic
 * profile (duncederby-landing, src/profile/palettes.ts); the lab uses Chalkboard only.
 *
 * Everything that is drawn (CSS, canvas, sprites) uses these colors only. Code refers to roles
 * (`outline`, `paper`) or aliases (`on-primary`), never to hex values. This is the only file in
 * the repository that may contain a hex color; a unit test keeps docs/graphic-profile.md in sync.
 */

export const ROLES = [
  'bg',
  'surface',
  'outline',
  'ink',
  'muted',
  'primary',
  'secondary',
  'accent',
  'success',
  'danger',
  'cake',
  'cake-shade',
  'frosting',
  'plate',
  'paper',
  'paper-shade',
] as const
export type Role = (typeof ROLES)[number]

/** What each role is for. The names come from the game; in the lab they are simply 16 colors. */
export const ROLE_INFO: Record<Role, string> = {
  bg: 'Page background',
  surface: 'Panels and cards',
  outline: 'Darkest color: sprite outlines, borders, hard shadows',
  ink: 'Main text',
  muted: 'Secondary text, inactive things',
  primary: 'Main action',
  secondary: 'Second action color',
  accent: 'Highlights',
  success: 'Good results, YES',
  danger: 'Bad results, NO',
  cake: 'Warm orange-brown (skin, wood, bread)',
  'cake-shade': 'Dark brown (shading, wood grain)',
  frosting: 'Pink',
  plate: 'Pale slate (metal, porcelain)',
  paper: 'Cream paper (cards)',
  'paper-shade': 'Paper in shadow',
}

/** Semantic aliases. Each maps to one of the 16 roles, so a pairing never adds a color. */
export const ALIASES = [
  'text',
  'text-muted',
  'border',
  'stage',
  'focus',
  'on-primary',
  'on-secondary',
  'on-accent',
  'on-success',
  'on-danger',
] as const
export type Alias = (typeof ALIASES)[number]

export interface Palette {
  id: 'chalkboard'
  name: string
  colorScheme: 'light' | 'dark'
  colors: Record<Role, string>
  aliases: Record<Alias, Role>
}

export const CHALKBOARD: Palette = {
  id: 'chalkboard',
  name: 'Chalkboard',
  colorScheme: 'dark',
  colors: {
    bg: '#1b3227',
    surface: '#2a4a3a',
    outline: '#0b1511',
    ink: '#f3f1e7',
    muted: '#a8c4b3',
    primary: '#f6d55c',
    secondary: '#8ec4ec',
    accent: '#c9a6f2',
    success: '#8edb8c',
    danger: '#cc2a20',
    cake: '#d89a52',
    'cake-shade': '#7e4625',
    frosting: '#f8bcd5',
    plate: '#d0dadb',
    paper: '#eedcae',
    'paper-shade': '#b39c6a',
  },
  aliases: {
    text: 'ink',
    'text-muted': 'muted',
    border: 'outline',
    stage: 'surface',
    focus: 'primary',
    'on-primary': 'outline',
    'on-secondary': 'outline',
    'on-accent': 'outline',
    'on-success': 'outline',
    'on-danger': 'ink',
  },
}

export type ColorName = Role | Alias

export function isRole(value: unknown): value is Role {
  return typeof value === 'string' && (ROLES as readonly string[]).includes(value)
}

/** The role a role-or-alias stands for. */
export function resolveRole(name: ColorName, palette: Palette = CHALKBOARD): Role {
  return isRole(name) ? name : palette.aliases[name]
}

/** The hex value of a role or alias. */
export function resolveColor(name: ColorName, palette: Palette = CHALKBOARD): string {
  return palette.colors[resolveRole(name, palette)]
}
