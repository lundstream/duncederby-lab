/**
 * The home screen. One separate card per thing the player can do, each with its own state.
 * Nothing here reminds or nudges: no streaks, no countdowns, no "come back" lines.
 */
import type { HomeAction, HomeView } from '../shared/home.ts'
import { h, mount } from './kit/dom.ts'
import { judgeCanvas } from './kit/pixels.ts'

const BADGE: Record<HomeAction['state'], string> = {
  none: 'badge',
  started: 'badge badge--accent',
  finished: 'badge badge--success',
  unopened: 'badge',
  opened: 'badge badge--success',
}

export function hrefFor(a: Pick<HomeAction, 'kind' | 'exp'>): string {
  return `#/${a.kind}/${a.exp}`
}

function actionCard(a: HomeAction): HTMLElement {
  return h(
    'a',
    { class: 'card home-action', href: hrefFor(a), 'data-exp': a.exp, 'data-kind': a.kind, 'data-state': a.state },
    h('span', { class: 'home-action__label' }, a.label),
    h('span', { class: BADGE[a.state] }, a.stateLabel),
  )
}

const ABOUT = 'An anonymous test. The lab keeps a random id for this browser and what you do here. No names, no accounts.'

export function renderHome(root: HTMLElement, view: HomeView): void {
  const today = view.actions.filter((a) => a.kind === 'play')
  const results = view.actions.filter((a) => a.kind === 'results')
  const header = h(
    'header',
    { class: 'home-header' },
    judgeCanvas(2),
    h('div', null, h('h1', null, 'Dunce Derby Lab'), view.phase === 'open' ? h('p', { class: 'topbar__day' }, `Day ${view.day}`) : null),
  )

  if (view.phase === 'soon') {
    mount(root, header, h('p', { class: 'home-status lead' }, 'Opens soon.'), h('p', { class: 'note' }, ABOUT))
    return
  }

  if (view.phase === 'over') {
    mount(
      root,
      header,
      h('p', { class: 'home-status lead' }, 'The test is over, thank you.'),
      results.length ? h('nav', { class: 'home-actions', 'aria-label': 'Results' }, ...results.map(actionCard)) : null,
      h('p', { class: 'note' }, ABOUT),
    )
    return
  }

  mount(
    root,
    header,
    h('p', { class: 'muted home-intro' }, 'Each one can be played once a day.'),
    h('nav', { class: 'home-actions', 'aria-label': 'Today' }, ...today.map(actionCard)),
    results.length ? h('nav', { class: 'home-actions home-actions--results', 'aria-label': 'Yesterday' }, ...results.map(actionCard)) : null,
    h('p', { class: 'note' }, ABOUT),
  )
}
