/**
 * The statistics page (/stats/). Asks for the admin token (or takes ?admin= from the address),
 * keeps it in memory only, and shows the report: the shell's section, then one section per
 * experiment, all as plain text and tables. Downloads the raw log of the shown partition.
 */
import 'virtual:profile/tokens.css'
import '@fontsource/jersey-10/latin-400.css'
import '../profile/css/base.css'
import '../profile/css/ui.css'
import '../client/app.css'
import './stats.css'
import { h, mount } from '../client/kit/dom.ts'
import type { StatsBlock, StatsReport, StatsSection } from '../shared/stats.ts'

const root = document.getElementById('stats') as HTMLElement
root.className = 'page page--wide'
let token = new URLSearchParams(location.search).get('admin') ?? ''
let partition: 'live' | 'test' = new URLSearchParams(location.search).get('partition') === 'test' ? 'test' : 'live'

async function get(path: string): Promise<Response> {
  const res = await fetch(`${path}?partition=${partition}`, { headers: { 'x-lab-admin': token } })
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: string }
    throw new Error(body.error ?? `HTTP ${res.status}`)
  }
  return res
}

function login(message = ''): void {
  const input = h('input', { id: 'token', type: 'password', class: 'stats-token', autocomplete: 'off', value: token })
  mount(
    root,
    h('h1', null, 'Statistics'),
    h(
      'form',
      {
        class: 'stack',
        onsubmit: (e: Event) => {
          e.preventDefault()
          token = input.value.trim()
          void load()
        },
      },
      h('label', { for: 'token' }, 'Admin token'),
      input,
      h('button', { class: 'btn', type: 'submit' }, 'Show'),
      message ? h('p', { class: 'stats-error', role: 'alert' }, message) : null,
    ),
  )
  input.focus()
}

function block(b: StatsBlock): HTMLElement {
  if (b.kind === 'text') return h('p', null, b.text)
  return h(
    'div',
    { class: 'stats-table-wrap' },
    h(
      'table',
      { class: 'stats-table' },
      b.caption ? h('caption', null, b.caption) : null,
      h('thead', null, h('tr', null, ...b.columns.map((c) => h('th', { scope: 'col' }, c)))),
      h('tbody', null, ...b.rows.map((r) => h('tr', null, ...r.map((cell, i) => (i === 0 ? h('th', { scope: 'row' }, String(cell)) : h('td', null, String(cell))))))),
    ),
  )
}

function section(s: StatsSection): HTMLElement {
  return h(
    'section',
    { class: 'stats-section', id: `section-${s.id}` },
    h('h2', null, s.title),
    s.question ? h('p', { class: 'muted' }, `Question: ${s.question}`) : null,
    s.stopCriterion ? h('p', { class: 'muted' }, `Stop when: ${s.stopCriterion}`) : null,
    ...s.blocks.map(block),
  )
}

async function download(): Promise<void> {
  const res = await get('/api/admin/log')
  const url = URL.createObjectURL(await res.blob())
  const a = h('a', { href: url, download: `lab-${partition}-events.jsonl` })
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function render(r: StatsReport): void {
  const switchTo = (p: 'live' | 'test') => () => {
    partition = p
    void load()
  }
  mount(
    root,
    h('h1', null, 'Statistics'),
    h(
      'p',
      { class: 'muted' },
      `Day 1 is ${r.startDate} (${r.timeZone}), ${r.days} days. Today is day ${r.today}. ${r.events} events in the ${r.partition} data. Computed ${r.generatedAt.replace('T', ' ').slice(0, 19)} UTC.`,
    ),
    h(
      'div',
      { class: 'cluster stats-controls' },
      h('button', { class: `btn ${r.partition === 'live' ? '' : 'btn--quiet'}`, type: 'button', 'aria-pressed': String(r.partition === 'live'), onclick: switchTo('live') }, 'Real players'),
      h('button', { class: `btn ${r.partition === 'test' ? '' : 'btn--quiet'}`, type: 'button', 'aria-pressed': String(r.partition === 'test'), onclick: switchTo('test') }, 'Test data (day override)'),
      h('button', { class: 'btn btn--secondary', type: 'button', onclick: () => void download().catch((e: Error) => alert(e.message)) }, 'Download the raw log'),
      h('button', { class: 'btn btn--quiet', type: 'button', onclick: () => void load() }, 'Refresh'),
    ),
    ...r.sections.map(section),
  )
}

async function load(): Promise<void> {
  if (!token) return login()
  try {
    const res = await get('/api/admin/stats')
    render((await res.json()) as StatsReport)
  } catch (e) {
    login((e as Error).message)
  }
}

void load()
