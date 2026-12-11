/** The whole statistics report: the shell's section, then one section per experiment. */
import type { EventSpec } from '../shared/contract.ts'
import type { LogEvent } from '../shared/log.ts'
import type { StatsBlock, StatsReport, StatsSection } from '../shared/stats.ts'
import type { LabConfig } from './config.ts'
import { computeShellStats, type StatsExperiment, shellSection } from './stats.ts'

export interface StatsEntry extends StatsExperiment {
  question: string
  stopCriterion: string
  /** The experiment's declared events, listed under its section for whoever reads the raw log. */
  events?: Readonly<Record<string, EventSpec>>
  /** The experiment's own section, from the events of that experiment (its own and the shell's). */
  compute(events: LogEvent[], days: number): StatsBlock[]
}

export function buildReport(
  events: LogEvent[],
  partition: 'live' | 'test',
  config: Pick<LabConfig, 'days' | 'startDate' | 'timeZone'>,
  today: number,
  entries: readonly StatsEntry[],
  now: Date,
): StatsReport {
  const sections: StatsSection[] = [shellSection(computeShellStats(events, config.days, entries), entries)]
  for (const x of entries) {
    let blocks: StatsBlock[]
    try {
      blocks = x.compute(
        events.filter((e) => e.exp === x.id),
        config.days,
      )
    } catch (e) {
      blocks = [{ kind: 'text', text: `This section could not be computed: ${(e as Error).message}` }]
    }
    if (x.events && Object.keys(x.events).length) {
      blocks.push({
        kind: 'table',
        caption: 'Events this experiment logs',
        columns: ['Event', 'Logged by', 'What it means'],
        rows: Object.entries(x.events).map(([type, spec]) => [type, spec.from === 'client' ? 'the screen' : 'the server', spec.about]),
      })
    }
    sections.push({ id: x.id, title: x.title, question: x.question, stopCriterion: x.stopCriterion, blocks })
  }
  return {
    partition,
    generatedAt: now.toISOString(),
    startDate: config.startDate,
    timeZone: config.timeZone,
    days: config.days,
    today,
    events: events.length,
    sections,
  }
}
