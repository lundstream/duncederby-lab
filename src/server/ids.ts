/** Anonymous player ids: 128 random bits as 32 lower-case hex characters, nothing else. */
import { randomBytes } from 'node:crypto'

const ID_RE = /^[0-9a-f]{32}$/

export function newPlayerId(): string {
  return randomBytes(16).toString('hex')
}

export function isPlayerId(value: unknown): value is string {
  return typeof value === 'string' && ID_RE.test(value)
}

/**
 * How far to rotate a list of n things for a player. With two things this is the parity of the
 * id (its last hex digit), so half the players see one first and half the other. It is derived
 * from the id, so it never changes for a player.
 */
export function rotationFor(id: string, n: number): number {
  if (n <= 1) return 0
  return Number.parseInt(id.slice(-8), 16) % n
}

export function rotate<T>(items: readonly T[], by: number): T[] {
  if (items.length === 0) return []
  const k = ((by % items.length) + items.length) % items.length
  return [...items.slice(k), ...items.slice(0, k)]
}
