import { describe, expect, it } from 'vitest'
import { daysBetween, isIsoDate, isTimeZone, localDate, overriddenDay, testDay, type DayConfig } from './day.ts'

const stockholm: DayConfig = { startDate: '2026-12-12', days: 3, timeZone: 'Europe/Stockholm' }
const at = (iso: string) => new Date(iso)

describe('testDay in Europe/Stockholm (UTC+1 in winter)', () => {
  it.each([
    ['2026-12-11T12:00:00Z', 0, 'soon'],
    ['2026-12-11T22:59:59.999Z', 0, 'soon'], // 23:59:59.999 local, the evening before
    ['2026-12-11T23:00:00Z', 1, 'open'], // midnight local: day 1 starts
    ['2026-12-12T22:59:59Z', 1, 'open'],
    ['2026-12-12T23:00:00Z', 2, 'open'],
    ['2026-12-14T22:59:59Z', 3, 'open'], // last second of the last day
    ['2026-12-14T23:00:00Z', 4, 'over'],
    ['2027-01-20T10:00:00Z', 40, 'over'],
  ] as const)('%s is day %i (%s)', (iso, day, phase) => {
    expect(testDay(at(iso), stockholm)).toEqual({ day, phase })
  })

  it('is not fooled by UTC: 00:30 local on the start date is already day 1', () => {
    expect(localDate(at('2026-12-11T23:30:00Z'), 'Europe/Stockholm')).toBe('2026-12-12')
    expect(localDate(at('2026-12-11T23:30:00Z'), 'UTC')).toBe('2026-12-11')
    expect(testDay(at('2026-12-11T23:30:00Z'), stockholm).day).toBe(1)
    expect(testDay(at('2026-12-11T23:30:00Z'), { ...stockholm, timeZone: 'UTC' }).day).toBe(0)
  })
})

describe('daylight saving time', () => {
  it('spring forward (2027-03-28, a 23-hour day) keeps midnight boundaries', () => {
    const cfg: DayConfig = { startDate: '2027-03-27', days: 3, timeZone: 'Europe/Stockholm' }
    expect(testDay(at('2027-03-27T22:59:59Z'), cfg).day).toBe(1) // 23:59:59 CET
    expect(testDay(at('2027-03-27T23:00:00Z'), cfg).day).toBe(2) // 00:00 CET on the 28th
    expect(testDay(at('2027-03-28T21:59:59Z'), cfg).day).toBe(2) // 23:59:59 CEST
    expect(testDay(at('2027-03-28T22:00:00Z'), cfg).day).toBe(3) // 00:00 CEST on the 29th
  })

  it('fall back (2026-10-25, a 25-hour day) keeps midnight boundaries', () => {
    const cfg: DayConfig = { startDate: '2026-10-24', days: 3, timeZone: 'Europe/Stockholm' }
    expect(testDay(at('2026-10-24T21:59:59Z'), cfg).day).toBe(1) // 23:59:59 CEST
    expect(testDay(at('2026-10-24T22:00:00Z'), cfg).day).toBe(2) // 00:00 CEST on the 25th
    expect(testDay(at('2026-10-25T22:59:59Z'), cfg).day).toBe(2) // 23:59:59 CET, 25 hours later
    expect(testDay(at('2026-10-25T23:00:00Z'), cfg).day).toBe(3)
  })
})

describe('other time zones', () => {
  it('Pacific/Auckland is ahead of UTC', () => {
    const cfg: DayConfig = { startDate: '2026-12-12', days: 3, timeZone: 'Pacific/Auckland' } // UTC+13 in December
    expect(testDay(at('2026-12-11T10:59:59Z'), cfg).day).toBe(0)
    expect(testDay(at('2026-12-11T11:00:00Z'), cfg).day).toBe(1)
  })

  it('America/Los_Angeles is behind UTC', () => {
    const cfg: DayConfig = { startDate: '2026-12-12', days: 3, timeZone: 'America/Los_Angeles' } // UTC-8
    expect(testDay(at('2026-12-12T07:59:59Z'), cfg).day).toBe(0)
    expect(testDay(at('2026-12-12T08:00:00Z'), cfg).day).toBe(1)
  })
})

describe('helpers', () => {
  it('counts calendar days across months and years', () => {
    expect(daysBetween('2026-12-31', '2027-01-01')).toBe(1)
    expect(daysBetween('2027-02-28', '2027-03-01')).toBe(1)
    expect(daysBetween('2028-02-28', '2028-03-01')).toBe(2)
    expect(daysBetween('2026-12-12', '2026-12-10')).toBe(-2)
  })

  it('validates dates and time zones', () => {
    expect(isIsoDate('2026-12-12')).toBe(true)
    expect(isIsoDate('2026-02-30')).toBe(false)
    expect(isIsoDate('2026-1-2')).toBe(false)
    expect(isTimeZone('Europe/Stockholm')).toBe(true)
    expect(isTimeZone('Mars/Olympus')).toBe(false)
  })

  it('applies an override day with the same phases', () => {
    expect(overriddenDay(0, stockholm)).toEqual({ day: 0, phase: 'soon' })
    expect(overriddenDay(2, stockholm)).toEqual({ day: 2, phase: 'open' })
    expect(overriddenDay(4, stockholm)).toEqual({ day: 4, phase: 'over' })
  })
})
