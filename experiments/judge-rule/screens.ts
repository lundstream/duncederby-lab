/**
 * The Judge's Rule in the browser. Everything shown comes from the server's view; the browser
 * never knows a rule or a verdict before the Judge gives it.
 */
import { h, mount, reducedMotion, sleep } from '../../src/client/kit/dom.ts'
import { judgeCanvas, pixelCanvas } from '../../src/client/kit/pixels.ts'
import type { PlayContext, Screens } from '../../src/shared/contract.ts'
import { cardGrid } from './card-art.ts'
import { type Card, cardLabel } from './cards.ts'
import type { JudgeView, Reason, RunView } from './view.ts'
import './style.css'

type JudgeScreen = PlayContext<JudgeView>

const REASON_TEXT: Record<Reason, string> = {
  sure: 'I was sure',
  'two-theories': 'I had two theories and picked one',
  guessed: 'I guessed',
}

/** Under "Ask the Judge about", so a player looking for a missing card knows why it is missing. */
const HELD_BACK = 'Three cards are held back for the final verdicts.'

/** Scale for big cards: 3x where four fit in a row, otherwise 2x. */
const bigScale = () => (Math.min(window.innerWidth, 720) >= 340 ? 3 : 2)

function cardArt(card: Card, scale: number): HTMLCanvasElement {
  return pixelCanvas(cardGrid(card), scale, cardLabel(card))
}

function stamp(yes: boolean, land: boolean): HTMLElement {
  return h('span', { class: `stamp ${yes ? 'stamp--yes' : 'stamp--no'}${land ? ' stamp--land' : ''}` }, h('span', { class: 'stamp__label' }, yes ? 'YES' : 'NO'))
}

function mountJudge(screen: JudgeScreen): void {
  let view = screen.view
  let busy = false
  let error = ''
  /** Animation state, not stored: the card just ruled on, and how far a reveal has got. */
  let lastRuling: { card: Card; yes: boolean } | null = null
  let reveal: number | null = null
  let predictions: Array<boolean | null> = [null, null, null]
  let theoryDraft = ''

  const run = (): RunView | null => (view.stage === 'practice' ? view.practice : view.puzzle)

  async function send(input: unknown): Promise<JudgeView | null> {
    if (busy) return null
    busy = true
    error = ''
    render()
    try {
      return await screen.act(input)
    } catch (e) {
      error = (e as Error).message
      return null
    } finally {
      busy = false
    }
  }

  async function ask(card: Card) {
    const next = await send({ type: 'ask', card: card.id })
    if (next) {
      view = next
      const r = run()
      const last = r?.asked.at(-1)
      lastRuling = last ? { card: last.card, yes: last.yes } : null
    }
    render()
  }

  async function predict() {
    const answers = predictions.map((p) => p === true)
    const next = await send({ type: 'predict', answers })
    if (!next) return render()
    view = next
    lastRuling = null
    reveal = 0
    render()
    const step = reducedMotion() ? 0 : 1100
    await sleep(reducedMotion() ? 400 : 500)
    for (let i = 1; i <= 3; i++) {
      reveal = i
      render()
      if (i < 3) await sleep(step)
    }
    await sleep(reducedMotion() ? 0 : 700)
    reveal = null
    render()
    document.querySelector<HTMLElement>('.judge-result')?.focus({ preventScroll: true })
  }

  async function simple(input: unknown) {
    const next = await send(input)
    if (next) {
      view = next
      lastRuling = null
      if ((input as { type: string }).type === 'continue') {
        predictions = [null, null, null]
        theoryDraft = ''
      }
    }
    render()
    if ((input as { type: string }).type === 'continue') window.scrollTo({ top: 0 })
  }

  function render(): void {
    const r = run()
    if (!r) {
      mount(screen.root, h('p', null, 'Nothing to show.'))
      return
    }
    const practice = r.kind === 'practice'
    mount(
      screen.root,
      h('div', { class: 'topbar' }, h('button', { class: 'back', type: 'button', onclick: screen.home }, 'Home'), h('span', { class: 'topbar__day' }, `Day ${view.day}`)),
      h('h1', null, screen.title),
      practice ? h('p', { class: 'badge badge--accent judge-practice' }, 'Practice round. It does not count.') : null,
      rulesPanel(),
      bench(r),
      piles(r),
      phaseSection(r),
      error ? h('p', { class: 'judge-error', role: 'alert' }, error) : null,
    )
  }

  function rulesPanel(): HTMLElement {
    return h(
      'details',
      { class: 'panel judge-rules', open: true },
      h('summary', null, 'The secret rule'),
      h('p', null, 'One condition, or two about different things that must both hold.'),
      h(
        'ul',
        null,
        h('li', null, 'Shape: triangle or square.'),
        h('li', null, 'Pattern: striped or plain.'),
        h('li', null, 'Dots under the shape: exactly one, two or three, or at least two.'),
      ),
    )
  }

  function bench(r: RunView): HTMLElement {
    let ruling: HTMLElement | null = null
    let caption = ''
    if (reveal !== null && r.finals && r.verdicts) {
      const i = Math.max(0, reveal - 1)
      const card = r.finals[i]!
      ruling = h('div', { class: 'judge-ruling' }, cardArt(card, 2), reveal > 0 ? stamp(r.verdicts[i]!, true) : null)
      caption = reveal > 0 ? `Card ${reveal} of 3.` : 'The Judge rules on your three cards.'
    } else if (lastRuling) {
      ruling = h('div', { class: 'judge-ruling' }, cardArt(lastRuling.card, 2), stamp(lastRuling.yes, true))
      caption = lastRuling.yes ? 'YES. The card goes on the YES pile.' : 'NO. The card goes on the NO pile.'
    } else if (r.phase === 'investigate') {
      caption = r.asked.length === 0 ? 'Pick a card for the Judge to rule on, or call it now.' : 'Pick another card, or call it.'
    }
    return h(
      'section',
      { class: 'judge-bench', 'aria-live': 'polite' },
      judgeCanvas(window.innerWidth >= 720 ? 3 : 2),
      h('div', { class: 'judge-bench__side' }, ruling, caption ? h('p', { class: 'judge-caption' }, caption) : null),
    )
  }

  function pile(title: string, yes: boolean, cards: Card[], newest: string | null): HTMLElement {
    return h(
      'section',
      { class: `judge-pile judge-pile--${yes ? 'yes' : 'no'}`, 'aria-label': `${title} pile` },
      h('h2', { class: 'judge-pile__title' }, stamp(yes, false)),
      h(
        'div',
        { class: 'judge-pile__cards' },
        ...cards.map((c) => h('div', { class: `judge-pile__card${c.id === newest ? ' is-new' : ''}` }, cardArt(c, 2))),
      ),
    )
  }

  function piles(r: RunView): HTMLElement {
    const yes = [r.yes, ...r.asked.filter((a) => a.yes).map((a) => a.card)]
    const no = [r.no, ...r.asked.filter((a) => !a.yes).map((a) => a.card)]
    const newest = lastRuling?.card.id ?? null
    return h('div', { class: 'judge-piles' }, pile('YES', true, yes, newest), pile('NO', false, no, newest))
  }

  function phaseSection(r: RunView): HTMLElement {
    switch (r.phase) {
      case 'investigate':
        return h(
          'section',
          { class: 'judge-phase' },
          r.table.length
            ? h(
                'div',
                null,
                h('h2', { class: 'section-label' }, 'Ask the Judge about'),
                h('p', { class: 'judge-held' }, HELD_BACK),
                h(
                  'div',
                  { class: 'judge-table' },
                  ...r.table.map((c) =>
                    h('button', { class: 'judge-card', type: 'button', disabled: busy, 'aria-label': `Ask about: ${cardLabel(c)}`, onclick: () => ask(c) }, cardArt(c, bigScale())),
                  ),
                ),
              )
            : h('div', null, h('p', { class: 'muted' }, 'No cards left to ask about.'), h('p', { class: 'judge-held' }, HELD_BACK)),
          h('button', { class: 'btn btn--wide judge-call', type: 'button', disabled: busy, onclick: () => simple({ type: 'call' }) }, 'Call it'),
        )
      case 'theory': {
        const area = h('textarea', {
          id: 'judge-theory',
          class: 'judge-theory',
          rows: 3,
          maxLength: 300,
          value: theoryDraft,
          oninput: (e: Event) => {
            theoryDraft = (e.target as HTMLTextAreaElement).value
          },
        })
        return h(
          'section',
          { class: 'judge-phase stack' },
          h('label', { for: 'judge-theory', class: 'lead' }, 'Say the rule in your own words'),
          area,
          h('p', { class: 'muted' }, 'You can skip this, but it helps us a lot.'),
          h(
            'div',
            { class: 'cluster' },
            h('button', { class: 'btn', type: 'button', disabled: busy, onclick: () => simple({ type: 'theory', text: theoryDraft.trim() || null }) }, 'Next'),
            h('button', { class: 'btn btn--quiet', type: 'button', disabled: busy, onclick: () => simple({ type: 'theory', text: null }) }, 'Skip'),
          ),
        )
      }
      case 'predict':
        return h(
          'section',
          { class: 'judge-phase stack' },
          h('h2', { class: 'lead' }, 'Will the Judge say YES or NO to these three cards?'),
          h('div', { class: 'judge-finals' }, ...r.finals!.map((c, i) => finalCard(c, i, null))),
          h(
            'button',
            { class: 'btn btn--wide', type: 'button', disabled: busy || predictions.some((p) => p === null), onclick: predict },
            'Show the verdicts',
          ),
        )
      case 'done':
        return done(r)
    }
  }

  function finalCard(card: Card, i: number, r: RunView | null): HTMLElement {
    const answered = predictions[i]
    if (!r) {
      const choose = (yes: boolean) => {
        predictions[i] = yes
        render()
      }
      return h(
        'div',
        { class: 'judge-final', role: 'group', 'aria-label': `Card ${i + 1}: ${cardLabel(card)}` },
        cardArt(card, bigScale()),
        h(
          'div',
          { class: 'judge-final__choice' },
          h('button', { class: 'btn btn--yes', type: 'button', 'aria-pressed': String(answered === true), onclick: () => choose(true) }, 'YES'),
          h('button', { class: 'btn btn--no', type: 'button', 'aria-pressed': String(answered === false), onclick: () => choose(false) }, 'NO'),
        ),
      )
    }
    const shown = reveal === null || i < reveal
    const verdict = r.verdicts![i]!
    const guess = r.predictions?.[i]
    const right = guess === verdict
    return h(
      'div',
      { class: 'judge-final', role: 'group', 'aria-label': `Card ${i + 1}: ${cardLabel(card)}` },
      cardArt(card, bigScale()),
      h('p', { class: 'judge-final__guess' }, `You said ${guess ? 'YES' : 'NO'}`),
      shown ? stamp(verdict, false) : h('span', { class: 'judge-final__wait' }, '...'),
      shown ? h('span', { class: `badge ${right ? 'badge--success' : 'badge--danger'}` }, right ? 'Right' : 'Wrong') : null,
    )
  }

  function done(r: RunView): HTMLElement {
    const finals = h('div', { class: 'judge-finals' }, ...r.finals!.map((c, i) => finalCard(c, i, r)))
    if (reveal !== null) return h('section', { class: 'judge-phase stack' }, h('h2', { class: 'lead' }, 'The verdicts'), finals)
    const practice = r.kind === 'practice'
    const n = r.asked.length
    const result = h(
      'div',
      { class: 'panel judge-result stack', tabindex: -1 },
      h('p', { class: 'lead' }, `The rule: ${r.rule}.`),
      h('p', { class: 'judge-result__outcome' }, h('span', { class: `badge ${r.solved ? 'badge--success' : 'badge--danger'}` }, r.solved ? 'Solved' : 'Not solved')),
      h('p', { class: 'lead' }, `Called it after ${n} ${n === 1 ? 'card' : 'cards'}.`),
      h('p', { class: 'muted' }, 'The Judge is not impressed.'),
    )
    const after: Array<HTMLElement | null> = []
    if (practice) {
      after.push(
        h('p', null, "That was the practice. Now today's puzzle, which counts."),
        h('button', { class: 'btn btn--wide', type: 'button', disabled: busy, onclick: () => simple({ type: 'continue' }) }, "Start today's puzzle"),
      )
    } else if (!view.reason) {
      after.push(
        h(
          'section',
          { class: 'stack judge-reason' },
          h('h2', { class: 'lead' }, 'Why did you call it when you did?'),
          ...(Object.keys(REASON_TEXT) as Reason[]).map((k) =>
            h('button', { class: 'btn btn--secondary btn--wide', type: 'button', disabled: busy, onclick: () => simple({ type: 'reason', reason: k }) }, REASON_TEXT[k]),
          ),
        ),
      )
    } else {
      after.push(h('p', { class: 'muted' }, `You said: ${REASON_TEXT[view.reason]}. Thank you.`), view.share ? screen.shareBox(view.share) : null)
    }
    return h('section', { class: 'judge-phase stack' }, h('h2', { class: 'lead' }, 'The verdicts'), finals, result, ...after)
  }

  render()
}

const screens: Screens = { play: mountJudge }
export default screens
