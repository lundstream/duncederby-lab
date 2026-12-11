/**
 * Configuration from environment variables. See README.md, "Environment variables".
 * Invalid values stop the server with a message that names the variable (never its value if it is
 * the admin token).
 */
import { resolve } from 'node:path'
import { type DayConfig, isIsoDate, isTimeZone, localDate } from '../shared/day.ts'

export interface LabConfig extends DayConfig {
  /** Protects statistics and the day override; null switches both off. */
  adminToken: string | null
  port: number
  dataDir: string
}

export class ConfigError extends Error {
  override name = 'ConfigError'
}

export const DEFAULTS = { days: 3, timeZone: 'Europe/Stockholm', port: 8091, dataDir: 'data' } as const

export function readConfig(env: Record<string, string | undefined>, now: Date = new Date()): LabConfig {
  const timeZone = env.LAB_TIMEZONE?.trim() || DEFAULTS.timeZone
  if (!isTimeZone(timeZone)) throw new ConfigError(`LAB_TIMEZONE is not a known IANA time zone: ${timeZone}`)

  const startDate = env.LAB_START_DATE?.trim() || localDate(now, timeZone)
  if (!isIsoDate(startDate)) throw new ConfigError(`LAB_START_DATE must be a real date as YYYY-MM-DD, got: ${startDate}`)

  const daysText = env.LAB_DAYS?.trim() || String(DEFAULTS.days)
  const days = Number(daysText)
  if (!Number.isInteger(days) || days < 1 || days > 366) throw new ConfigError(`LAB_DAYS must be a whole number from 1 to 366, got: ${daysText}`)

  const portText = env.PORT?.trim() || String(DEFAULTS.port)
  const port = Number(portText)
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new ConfigError(`PORT must be a port number, got: ${portText}`)

  const adminToken = env.LAB_ADMIN_TOKEN?.trim() || null
  if (adminToken !== null && adminToken.length < 16) throw new ConfigError('LAB_ADMIN_TOKEN must be at least 16 characters long')

  return { startDate, days, timeZone, adminToken, port, dataDir: resolve(env.LAB_DATA_DIR?.trim() || DEFAULTS.dataDir) }
}
