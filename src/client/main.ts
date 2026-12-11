import 'virtual:profile/tokens.css'
import '@fontsource/jersey-10/latin-400.css'
import '../profile/css/base.css'
import '../profile/css/ui.css'
import './app.css'
import type { ExperimentDefinition } from '../shared/contract.ts'
import type { HomeView } from '../shared/home.ts'
import { logEvent, post, visit } from './api.ts'
import { EXPERIMENTS } from './experiments.ts'
import { renderHome } from './home.ts'
import { h, mount } from './kit/dom.ts'
import { shareBox } from './kit/share.ts'

const app = document.getElementById('app') as HTMLElement
app.className = 'page'
let lastHome: HomeView | null = null

const home = () => {
  location.hash = '#/'
}

function showError(message: string): void {
  mount(
    app,
    h('h1', null, 'Dunce Derby Lab'),
    h('p', { class: 'lead' }, message),
    h('div', { class: 'cluster' }, h('button', { class: 'btn', type: 'button', onclick: () => location.reload() }, 'Try again'), h('a', { class: 'back', href: '#/' }, 'Home')),
  )
}

async function showHome(): Promise<void> {
  lastHome = await post<HomeView>('/api/home')
  renderHome(app, lastHome)
}

async function showPlay(x: ExperimentDefinition): Promise<void> {
  const [screens, opened] = await Promise.all([x.screens(), post<{ day: number; view: unknown }>(`/api/exp/${x.id}/open`)])
  if (opened.view === null) return home()
  screens.default.play({
    root: app,
    day: opened.day,
    title: x.title,
    view: opened.view,
    act: async (input) => (await post<{ view: unknown }>(`/api/exp/${x.id}/act`, { input })).view,
    log: (type, data) => void logEvent(x.id, type, data),
    shareBox: (line) => shareBox(x.id, line),
    home,
  })
}

async function showResults(x: ExperimentDefinition): Promise<void> {
  const [screens, r] = await Promise.all([x.screens(), post<{ day: number; view: unknown }>(`/api/exp/${x.id}/results`)])
  const label = lastHome?.actions.find((a) => a.kind === 'results' && a.exp === x.id)?.label ?? x.labels.results ?? "Yesterday's results"
  if (!screens.default.results) return home()
  screens.default.results({ root: app, day: r.day, title: label, view: r.view, log: (type, data) => void logEvent(x.id, type, data), home })
}

async function route(): Promise<void> {
  const [kind, id] = location.hash.replace(/^#\/?/, '').split('/')
  const x = id ? EXPERIMENTS.get(id) : undefined
  try {
    if (x && kind === 'play') await showPlay(x)
    else if (x && kind === 'results') await showResults(x)
    else await showHome()
    window.scrollTo({ top: 0 })
  } catch (e) {
    showError(e instanceof Error ? e.message : 'Something went wrong.')
  }
}

window.addEventListener('hashchange', () => void route())
visit()
  .then(() => route())
  .catch((e: Error) => showError(e.message))
