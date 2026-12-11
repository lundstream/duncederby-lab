/** Think Like Everyone Else in the browser: the 3 x 3 vote and the next day's tally. */
import { logEvent } from '../../src/client/api.ts'
import { h, mount } from '../../src/client/kit/dom.ts'
import { pixelCanvas } from '../../src/client/kit/pixels.ts'
import { pictureById } from './pictures.ts'
import type { PictureRef, TallyView, VoteView } from './view.ts'
import './style.css'

const EXP = 'think-alike'

export interface VoteScreen {
  root: HTMLElement
  view: VoteView
  act(input: unknown): Promise<VoteView>
  home(): void
}

export interface TallyScreen {
  root: HTMLElement
  view: TallyView
  home(): void
}

const tileScale = () => (window.innerWidth >= 600 ? 4 : 3)

function art(p: PictureRef, scale: number): HTMLCanvasElement {
  const pic = pictureById(p.id)
  if (!pic) throw new Error(`No picture ${p.id}`)
  return pixelCanvas(pic.grid, scale)
}

function topbar(label: string, home: () => void): HTMLElement {
  return h('div', { class: 'topbar' }, h('button', { class: 'back', type: 'button', onclick: home }, 'Home'), h('span', { class: 'topbar__day' }, label))
}

export function mountVote(screen: VoteScreen): void {
  let view = screen.view
  let selected: string | null = null
  let busy = false
  let error = ''
  if (!view.pick) void logEvent(EXP, 'vote-screen-opened')

  async function confirm() {
    if (!selected || busy) return
    busy = true
    error = ''
    render()
    try {
      view = await screen.act({ type: 'vote', picture: selected })
    } catch (e) {
      error = (e as Error).message
    } finally {
      busy = false
    }
    render()
    window.scrollTo({ top: 0 })
  }

  function render(): void {
    const label = (id: string | null) => view.pictures.find((p) => p.id === id)?.label ?? ''
    if (view.pick) {
      const pick = view.pictures.find((p) => p.id === view.pick)!
      mount(
        screen.root,
        topbar(`Day ${view.day}`, screen.home),
        h('h1', null, 'Think Like Everyone Else'),
        h('div', { class: 'panel vote-done stack' }, h('div', { class: 'vote-done__pick' }, art(pick, 4), h('p', { class: 'lead' }, `Your vote: ${pick.label}.`)), h('p', { class: 'lead' }, 'The tally opens tomorrow.')),
      )
      return
    }
    mount(
      screen.root,
      topbar(`Day ${view.day}`, screen.home),
      h('h1', null, 'Think Like Everyone Else'),
      h('p', { class: 'lead vote-instruction' }, 'Pick the one you think most players will pick.'),
      h(
        'div',
        { class: 'vote-grid', role: 'radiogroup', 'aria-label': 'Pictures' },
        ...view.pictures.map((p) =>
          h(
            'button',
            {
              class: `vote-tile${selected === p.id ? ' is-selected' : ''}`,
              type: 'button',
              role: 'radio',
              'aria-checked': String(selected === p.id),
              disabled: busy,
              onclick: () => {
                selected = p.id
                render()
              },
            },
            art(p, tileScale()),
            h('span', { class: 'vote-tile__label' }, p.label),
          ),
        ),
      ),
      h('button', { class: 'btn btn--wide vote-confirm', type: 'button', disabled: !selected || busy, onclick: confirm }, selected ? `Vote for ${label(selected)}` : 'Pick one first'),
      h('p', { class: 'muted' }, 'One vote a day. It is final once you confirm.'),
      error ? h('p', { class: 'vote-error', role: 'alert' }, error) : null,
    )
  }

  render()
}

export function mountTally(screen: TallyScreen, title: string): void {
  const t = screen.view
  void logEvent(EXP, 'tally-opened', { tallyDay: t.day })
  const max = Math.max(1, ...t.pictures.map((p) => p.votes))
  let verdict: string
  if (t.total === 0) verdict = 'Nobody voted that day.'
  else if (!t.own) verdict = 'You did not vote that day.'
  else verdict = t.winners.includes(t.own) ? 'You thought like everyone else.' : 'You did not think like everyone else.'
  const rows = [...t.pictures].sort((a, b) => b.votes - a.votes)
  mount(
    screen.root,
    topbar(`Votes of day ${t.day}`, screen.home),
    h('h1', null, title),
    h('p', { class: 'muted' }, `Think Like Everyone Else, day ${t.day}. ${t.total} ${t.total === 1 ? 'vote' : 'votes'}.`),
    h('p', { class: 'lead tally-verdict' }, verdict),
    h(
      'ol',
      { class: 'tally' },
      ...rows.map((p) => {
        const bar = h('span', { class: 'tally__bar' })
        bar.style.width = `${(p.votes / max) * 100}%`
        const winner = t.winners.includes(p.id)
        const own = t.own === p.id
        return h(
          'li',
          { class: `tally__row${winner ? ' is-winner' : ''}${own ? ' is-own' : ''}` },
          art(p, 2),
          h(
            'div',
            { class: 'tally__main' },
            h(
              'div',
              { class: 'tally__head' },
              h('span', null, p.label),
              winner ? h('span', { class: 'badge badge--primary' }, t.winners.length > 1 ? 'Shared top' : 'Top') : null,
              own ? h('span', { class: 'badge badge--secondary' }, 'Your pick') : null,
            ),
            h('div', { class: 'tally__track' }, bar),
          ),
          h('span', { class: 'tally__count' }, String(p.votes)),
        )
      }),
    ),
  )
}
