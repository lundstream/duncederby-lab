import 'virtual:profile/tokens.css'
import '@fontsource/jersey-10/latin-400.css'
import '../profile/css/base.css'
import '../profile/css/ui.css'
import './app.css'
import { post, type VisitInfo, visit } from './api.ts'
import { h, mount } from './kit/dom.ts'
import { judgeCanvas } from './kit/pixels.ts'

const app = document.getElementById('app') as HTMLElement
app.className = 'page'
let info: VisitInfo | null = null

const home = () => {
  location.hash = '#/'
}

function showError(message: string): void {
  mount(app, h('h1', null, 'Dunce Derby Lab'), h('p', { class: 'lead' }, message), h('button', { class: 'btn', type: 'button', onclick: () => location.reload() }, 'Try again'))
}

function showHome(): void {
  mount(
    app,
    h('h1', null, 'Dunce Derby Lab'),
    judgeCanvas(3),
    h('p', { class: 'muted' }, info ? `Day ${info.day}` : ''),
    h('a', { class: 'card', href: '#/play/judge-rule' }, "Today's Judge puzzle"),
  )
}

async function showJudge(): Promise<void> {
  const [{ mountJudge }, opened] = await Promise.all([
    import('../../experiments/judge-rule/screens.ts'),
    post<{ day: number; view: unknown }>('/api/judge-rule/open'),
  ])
  if (!opened.view) return showHome()
  mountJudge({
    root: app,
    view: opened.view as never,
    act: async (input) => (await post<{ view: never }>('/api/judge-rule/act', { input })).view,
    home,
  })
}

async function route(): Promise<void> {
  const path = location.hash.replace(/^#\/?/, '')
  try {
    if (path === 'play/judge-rule') await showJudge()
    else showHome()
    window.scrollTo({ top: 0 })
  } catch (e) {
    showError((e as Error).message)
  }
}

window.addEventListener('hashchange', () => void route())
visit()
  .then((v) => {
    info = v
    return route()
  })
  .catch((e: Error) => showError(e.message))
