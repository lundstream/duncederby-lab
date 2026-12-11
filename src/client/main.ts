import 'virtual:profile/tokens.css'
import '@fontsource/jersey-10/latin-400.css'
import '../profile/css/base.css'
import '../profile/css/ui.css'
import './app.css'
import type { HomeView } from '../shared/home.ts'
import { ApiError, post, visit } from './api.ts'
import { renderHome } from './home.ts'
import { h, mount } from './kit/dom.ts'

const app = document.getElementById('app') as HTMLElement
app.className = 'page'
let lastHome: HomeView | null = null

const home = () => {
  location.hash = '#/'
}

/** The experiments' screens, loaded when first opened. */
const SCREENS: Record<string, { play?: () => Promise<void>; results?: (title: string) => Promise<void> }> = {
  'judge-rule': {
    async play() {
      const [{ mountJudge }, opened] = await Promise.all([import('../../experiments/judge-rule/screens.ts'), post<{ view: unknown }>('/api/judge-rule/open')])
      if (!opened.view) return home()
      mountJudge({ root: app, view: opened.view as never, act: async (input) => (await post<{ view: never }>('/api/judge-rule/act', { input })).view, home })
    },
  },
  'think-alike': {
    async play() {
      const [{ mountVote }, opened] = await Promise.all([import('../../experiments/think-alike/screens.ts'), post<{ view: unknown }>('/api/think-alike/open')])
      if (!opened.view) return home()
      mountVote({ root: app, view: opened.view as never, act: async (input) => (await post<{ view: never }>('/api/think-alike/act', { input })).view, home })
    },
    async results(title) {
      const [{ mountTally }, r] = await Promise.all([import('../../experiments/think-alike/screens.ts'), post<{ view: unknown }>('/api/think-alike/results')])
      mountTally({ root: app, view: r.view as never, home }, title)
    },
  },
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

async function route(): Promise<void> {
  const [kind, exp] = location.hash.replace(/^#\/?/, '').split('/')
  try {
    const screens = exp ? SCREENS[exp] : undefined
    if (kind === 'play' && screens?.play) await screens.play()
    else if (kind === 'results' && screens?.results) {
      const label = lastHome?.actions.find((a) => a.kind === 'results' && a.exp === exp)?.label ?? "Yesterday's results"
      await screens.results(label)
    } else await showHome()
    window.scrollTo({ top: 0 })
  } catch (e) {
    showError(e instanceof ApiError || e instanceof Error ? e.message : 'Something went wrong.')
  }
}

window.addEventListener('hashchange', () => void route())
visit()
  .then(() => route())
  .catch((e: Error) => showError(e.message))
