/**
 * The shell's statistics, computed from the log alone. Pure functions, tested with a fixture log.
 *
 * Per test day and in total: players who visited (any event that day), and per experiment how many
 * attempts were started and finished. For day 2 on: how many returning players (seen on an earlier
 * test day) opened each action, and in which order. And one row per player with what they did.
 */
import type { ActionKind, LogEvent } from '../shared/log.ts'
import { SHELL_EVENTS } from '../shared/log.ts'
import { type Cell, shortId, type StatsBlock, type StatsSection, testDays } from '../shared/stats.ts'

export interface StatsExperiment {
  id: string
  title: string
  /** Label per action kind the experiment has ("Today's vote", "Yesterday's tally"). */
  actions: Partial<Record<ActionKind, string>>
}

export interface ShellStats {
  days: number[]
  visitors: Record<number, number>
  visitorsTotal: number
  /** Distinct players seen only before day 1 or only after the last day. */
  visitorsBefore: number
  visitorsAfter: number
  attempts: Array<{ exp: string; perDay: Record<number, { started: number; finished: number }>; total: { started: number; finished: number } }>
  returning: Array<{
    day: number
    players: number
    actions: Array<{ exp: string; kind: ActionKind; label: string; players: number }>
    orders: Array<{ sequence: string[]; players: number }>
    openedNothing: number
  }>
  players: Array<{ id: string; firstListed: string | null; days: Record<number, string[]> }>
}

/** "Today's Judge puzzle" -> "Judge puzzle", "Yesterday's tally" -> "Tally": short names for tables. */
export function shortLabel(label: string): string {
  const s = label.replace(/^(today's|yesterday's|the last)\s+/i, '')
  return s.charAt(0).toUpperCase() + s.slice(1)
}

export function computeShellStats(events: readonly LogEvent[], days: number, experiments: readonly StatsExperiment[]): ShellStats {
  const dayList = testDays(days)
  const inTest = (d: number) => d >= 1 && d <= days
  const byDay = new Map<number, LogEvent[]>()
  for (const e of events) {
    const list = byDay.get(e.day) ?? []
    list.push(e)
    byDay.set(e.day, list)
  }
  const idsOn = (d: number) => new Set((byDay.get(d) ?? []).map((e) => e.id))

  const visitors: Record<number, number> = {}
  const allInTest = new Set<string>()
  for (const d of dayList) {
    const ids = idsOn(d)
    visitors[d] = ids.size
    for (const id of ids) allInTest.add(id)
  }
  const outside = (pred: (d: number) => boolean) => new Set(events.filter((e) => pred(e.day) && !allInTest.has(e.id)).map((e) => e.id)).size

  const attempts = experiments.map((x) => {
    const perDay: Record<number, { started: number; finished: number }> = {}
    const total = { started: 0, finished: 0 }
    for (const d of dayList) {
      const list = (byDay.get(d) ?? []).filter((e) => e.exp === x.id)
      const started = list.filter((e) => e.type === SHELL_EVENTS.attemptStarted).length
      const finished = list.filter((e) => e.type === SHELL_EVENTS.attemptFinished).length
      perDay[d] = { started, finished }
      total.started += started
      total.finished += finished
    }
    return { exp: x.id, perDay, total }
  })

  const labelOf = (exp: string | null, kind: ActionKind) => {
    const x = experiments.find((e) => e.id === exp)
    return x?.actions[kind] ?? `${exp} ${kind}`
  }

  const returning: ShellStats['returning'] = []
  for (const d of dayList.filter((x) => x >= 2)) {
    const earlier = new Set<string>()
    for (let p = 1; p < d; p++) for (const id of idsOn(p)) earlier.add(id)
    const back = [...idsOn(d)].filter((id) => earlier.has(id))
    const opened = (byDay.get(d) ?? []).filter((e) => e.type === SHELL_EVENTS.opened && back.includes(e.id)).sort((a, b) => a.t.localeCompare(b.t))
    const actions = experiments.flatMap((x) =>
      (Object.keys(x.actions) as ActionKind[]).map((kind) => ({
        exp: x.id,
        kind,
        label: labelOf(x.id, kind),
        players: new Set(opened.filter((e) => e.exp === x.id && e.data?.action === kind).map((e) => e.id)).size,
      })),
    )
    const sequences = new Map<string, number>()
    let openedNothing = 0
    for (const id of back) {
      const seq: string[] = []
      for (const e of opened.filter((x) => x.id === id)) {
        const label = shortLabel(labelOf(e.exp, e.data?.action as ActionKind))
        if (!seq.includes(label)) seq.push(label)
      }
      if (seq.length === 0) openedNothing++
      else sequences.set(seq.join(' > '), (sequences.get(seq.join(' > ')) ?? 0) + 1)
    }
    const orders = [...sequences.entries()].map(([s, n]) => ({ sequence: s.split(' > '), players: n })).sort((a, b) => b.players - a.players || a.sequence.join().localeCompare(b.sequence.join()))
    returning.push({ day: d, players: back.length, actions, orders, openedNothing })
  }

  const firstListed = new Map<string, string | null>()
  for (const e of events) {
    if (e.type === SHELL_EVENTS.firstVisit && !firstListed.has(e.id)) {
      const order = e.data?.order
      firstListed.set(e.id, Array.isArray(order) && typeof order[0] === 'string' ? order[0] : null)
    }
  }
  const players = [...allInTest].sort().map((id) => {
    const perDay: Record<number, string[]> = {}
    for (const d of dayList) {
      const list = (byDay.get(d) ?? []).filter((e) => e.id === id)
      if (list.length === 0) {
        perDay[d] = []
        continue
      }
      const done: string[] = []
      for (const x of experiments) {
        const mine = list.filter((e) => e.exp === x.id)
        if (x.actions.play) {
          if (mine.some((e) => e.type === SHELL_EVENTS.attemptFinished)) done.push(`${shortLabel(x.actions.play)}: finished`)
          else if (mine.some((e) => e.type === SHELL_EVENTS.attemptStarted || (e.type === SHELL_EVENTS.opened && e.data?.action === 'play'))) done.push(`${shortLabel(x.actions.play)}: started`)
        }
        if (x.actions.results && mine.some((e) => e.type === SHELL_EVENTS.opened && e.data?.action === 'results')) done.push(`${shortLabel(x.actions.results)}: opened`)
      }
      perDay[d] = done.length ? done : ['visited only']
    }
    return { id, firstListed: firstListed.get(id) ?? null, days: perDay }
  })

  return {
    days: dayList,
    visitors,
    visitorsTotal: allInTest.size,
    visitorsBefore: outside((d) => d < 1),
    visitorsAfter: outside((d) => !inTest(d) && d > days),
    attempts,
    returning,
    players,
  }
}

/** The shell's numbers as blocks for the statistics page. */
export function shellSection(s: ShellStats, experiments: readonly StatsExperiment[]): StatsSection {
  const title = (id: string) => experiments.find((x) => x.id === id)?.title ?? id
  const dayCols = s.days.map((d) => `Day ${d}`)
  const blocks: StatsBlock[] = [
    {
      kind: 'table',
      caption: 'Players and attempts',
      columns: ['', ...dayCols, 'Total'],
      rows: [
        ['Players who visited', ...s.days.map((d) => s.visitors[d] ?? 0), s.visitorsTotal],
        ...s.attempts.flatMap((a): Cell[][] => [
          [`${title(a.exp)}: started`, ...s.days.map((d) => a.perDay[d]?.started ?? 0), a.total.started],
          [`${title(a.exp)}: finished`, ...s.days.map((d) => a.perDay[d]?.finished ?? 0), a.total.finished],
        ]),
      ],
    },
  ]
  if (s.visitorsBefore || s.visitorsAfter) {
    blocks.push({ kind: 'text', text: `Seen only outside the test days: ${s.visitorsBefore} before day 1, ${s.visitorsAfter} after the last day.` })
  }
  for (const r of s.returning) {
    blocks.push({
      kind: 'table',
      caption: `Day ${r.day}: what the ${r.players} returning players opened`,
      columns: ['Action', 'Returning players who opened it'],
      rows: [...r.actions.map((a): Cell[] => [a.label, a.players]), ['Nothing', r.openedNothing]],
    })
    blocks.push({
      kind: 'table',
      caption: `Day ${r.day}: order in which returning players opened them`,
      columns: ['Order', 'Players'],
      rows: r.orders.length ? r.orders.map((o): Cell[] => [o.sequence.join(', then '), o.players]) : [['No one opened anything', 0]],
    })
  }
  blocks.push({
    kind: 'table',
    caption: 'One row per player',
    columns: ['Player', 'Listed first', ...dayCols],
    rows: s.players.map((p): Cell[] => [shortId(p.id), p.firstListed ? title(p.firstListed) : '-', ...s.days.map((d) => (p.days[d] ?? []).join('; ') || '-')]),
  })
  return { id: 'shell', title: 'All experiments', blocks }
}
