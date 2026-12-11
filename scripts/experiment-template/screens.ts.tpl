/**
 * The screens. The shell gives each one a context: the view from the server, act() to send an
 * action, log() for the declared client events, and home(). Build with the shell's kit (h, mount,
 * pixelCanvas) and the profile's classes (btn, panel, card, badge, stamp, stack).
 */
import { h, mount } from '../../src/client/kit/dom.ts'
//#if next-day
import type { PlayContext, ResultsScreenContext, Screens } from '../../src/shared/contract.ts'
import type { PickView, ResultsView } from './view.ts'
//#else
import type { PlayContext, Screens } from '../../src/shared/contract.ts'
import type { PickView } from './view.ts'
//#end
import './style.css'

function play(ctx: PlayContext<PickView>): void {
  let view = ctx.view
  let error = ''
  if (!view.pick) ctx.log('question-shown')

  const render = () => {
    const top = h('div', { class: 'topbar' }, h('button', { class: 'back', type: 'button', onclick: ctx.home }, 'Home'), h('span', { class: 'topbar__day' }, `Day ${view.day}`))
    if (view.pick) {
//#if next-day
      mount(ctx.root, top, h('h1', null, ctx.title), h('p', { class: 'lead' }, `You picked ${view.pick}.`), h('p', { class: 'lead' }, 'The results open tomorrow.'))
//#else
      mount(ctx.root, top, h('h1', null, ctx.title), h('p', { class: 'lead' }, `You picked ${view.pick}. Thank you.`))
//#end
      return
    }
    mount(
      ctx.root,
      top,
      h('h1', null, ctx.title),
      h('p', { class: 'lead __ID__-question' }, view.question),
      h(
        'div',
        { class: 'stack' },
        ...view.options.map((option) =>
          h(
            'button',
            {
              class: 'btn btn--wide __ID__-option',
              type: 'button',
              onclick: async () => {
                try {
                  view = await ctx.act({ option })
                } catch (e) {
                  error = (e as Error).message
                }
                render()
              },
            },
            option,
          ),
        ),
      ),
      error ? h('p', { role: 'alert' }, error) : null,
    )
  }
  render()
}
//#if next-day

function results(ctx: ResultsScreenContext<ResultsView>): void {
  const r = ctx.view
  ctx.log('results-shown', { resultsDay: r.day })
  mount(
    ctx.root,
    h('div', { class: 'topbar' }, h('button', { class: 'back', type: 'button', onclick: ctx.home }, 'Home'), h('span', { class: 'topbar__day' }, `Picks of day ${r.day}`)),
    h('h1', null, ctx.title),
    h('p', { class: 'lead' }, r.question),
    h('ul', null, ...r.counts.map((c) => h('li', null, `${c.option}: ${c.picks}${r.own === c.option ? ' (your pick)' : ''}`))),
  )
}
//#end

//#if next-day
const screens: Screens = { play, results }
//#else
const screens: Screens = { play }
//#end
export default screens
