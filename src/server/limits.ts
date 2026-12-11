/**
 * Limits on what one id can send: how often (a token bucket per id) and how much (text length and
 * event size). In memory only; nothing about the sender is stored.
 */

export interface RateLimitOptions {
  /** Requests allowed in a burst. */
  capacity: number
  /** Requests regained per second. */
  perSecond: number
}

export class RateLimiter {
  readonly options: RateLimitOptions
  private readonly buckets = new Map<string, { tokens: number; at: number }>()

  constructor(options: RateLimitOptions) {
    this.options = options
  }

  /** Takes one token for `key`; false when the bucket is empty. */
  take(key: string, nowMs: number): boolean {
    const { capacity, perSecond } = this.options
    const b = this.buckets.get(key) ?? { tokens: capacity, at: nowMs }
    b.tokens = Math.min(capacity, b.tokens + ((nowMs - b.at) / 1000) * perSecond)
    b.at = nowMs
    const ok = b.tokens >= 1
    if (ok) b.tokens -= 1
    this.buckets.set(key, b)
    if (this.buckets.size > 50_000) this.sweep(nowMs)
    return ok
  }

  private sweep(nowMs: number): void {
    const full = this.options.capacity / this.options.perSecond
    for (const [k, b] of this.buckets) if ((nowMs - b.at) / 1000 > full) this.buckets.delete(k)
  }
}

/** Longest free text a player can send (an answer in their own words, for example). */
export const MAX_TEXT = 300
/** Longest event data, serialized. */
export const MAX_EVENT_BYTES = 4000

export function clipText(value: string, max = MAX_TEXT): string {
  const trimmed = value.replace(/\s+/g, ' ').trim()
  return [...trimmed].slice(0, max).join('')
}

/**
 * Makes event data safe to store: plain JSON only, every string clipped, at most MAX_EVENT_BYTES.
 * Returns null when nothing usable is left.
 */
export function cleanData(value: unknown, depth = 0): unknown {
  if (value === null || typeof value === 'boolean') return value
  if (typeof value === 'number') return Number.isFinite(value) ? value : null
  if (typeof value === 'string') return clipText(value)
  if (depth > 4) return null
  if (Array.isArray(value)) return value.slice(0, 50).map((v) => cleanData(v, depth + 1))
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(value as Record<string, unknown>).slice(0, 40)) {
      if (/^[a-zA-Z][a-zA-Z0-9_-]{0,39}$/.test(k)) out[k] = cleanData(v, depth + 1)
    }
    return out
  }
  return null
}

export function cleanEventData(value: unknown): Record<string, unknown> | undefined {
  if (value === undefined || value === null || typeof value !== 'object' || Array.isArray(value)) return undefined
  const cleaned = cleanData(value) as Record<string, unknown>
  if (JSON.stringify(cleaned).length > MAX_EVENT_BYTES) return { truncated: true }
  return cleaned
}
