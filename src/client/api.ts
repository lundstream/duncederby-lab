/**
 * Talking to the lab server. Every request carries the anonymous id; with `?day=N&admin=TOKEN` in
 * the address (verification only) it also carries the day override and the token. Nothing but the
 * id is ever written to browser storage.
 */

const STORAGE_KEY = 'duncederby-lab-id'

let memoryId: string | null = null

export function playerId(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEY) ?? memoryId
  } catch {
    return memoryId
  }
}

function rememberId(id: string): void {
  memoryId = id
  try {
    localStorage.setItem(STORAGE_KEY, id)
  } catch {
    /* storage blocked: the id lives as long as the page */
  }
}

/** The day override from the address, only when both parameters are there. */
export function override(): { day: string; admin: string } | null {
  const q = new URLSearchParams(location.search)
  const day = q.get('day')
  const admin = q.get('admin')
  return day && admin ? { day, admin } : null
}

export class ApiError extends Error {
  override name = 'ApiError'
  readonly status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

export function headers(): Record<string, string> {
  const out: Record<string, string> = { 'content-type': 'application/json' }
  const id = playerId()
  if (id) out['x-lab-player'] = id
  const o = override()
  if (o) {
    out['x-lab-day'] = o.day
    out['x-lab-admin'] = o.admin
  }
  return out
}

export async function post<T>(path: string, body: unknown = {}): Promise<T> {
  let res: Response
  try {
    res = await fetch(path, { method: 'POST', headers: headers(), body: JSON.stringify(body) })
  } catch {
    throw new ApiError(0, 'No connection. Try again.')
  }
  const data = (await res.json().catch(() => ({}))) as { error?: string }
  if (!res.ok) throw new ApiError(res.status, data.error ?? 'Something went wrong.')
  return data as T
}

export interface VisitInfo {
  id: string
  day: number
  phase: 'soon' | 'open' | 'over'
  days: number
  override: boolean
}

/** Called once per page load: logs the visit and keeps the id the server gives. */
export async function visit(): Promise<VisitInfo> {
  const info = await post<VisitInfo>('/api/visit')
  rememberId(info.id)
  return info
}

/** Logs an event an experiment declared as sent from the browser. */
export async function logEvent(exp: string, type: string, data?: Record<string, unknown>): Promise<void> {
  await post('/api/event', { exp, type, data }).catch(() => undefined)
}
