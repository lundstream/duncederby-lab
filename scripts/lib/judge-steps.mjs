/**
 * Browser steps and checks for The Judge's Rule, shared by verify-browser.mjs and verify-judge.mjs.
 * Verification tooling, not shell: it knows this one experiment by name. Run with Node's type
 * stripping (it reads the experiment's card data, puzzles and wording to know what to expect).
 */
import { sleep } from './cdp.mjs'

const { cardById, cardLabel } = await import('../../experiments/judge-rule/cards.ts')
const { verdict, ruleWords } = await import('../../experiments/judge-rule/rules.ts')
const { consistentRules, usefulCard } = await import('../../experiments/judge-rule/analysis.server.ts')
const T = await import('../../experiments/judge-rule/text.ts')
const { CHALKBOARD } = await import('../../src/profile/palettes.ts')

export const HELD_BACK = 'Three cards are held back for the final verdicts.'

export async function clickButton(page, text) {
  await page.waitFor(`[...document.querySelectorAll('button')].some((b) => b.textContent.trim() === ${JSON.stringify(text)} && !b.disabled)`)
  await page.evaluate(`[...document.querySelectorAll('button')].find((b) => b.textContent.trim() === ${JSON.stringify(text)} && !b.disabled).click()`)
}

/** Before the first card is asked: the held-back line is under "Ask the Judge about", on the first screen. */
export async function heldLineCheck(page, check, where) {
  const held = await page.evaluate(`(() => {
    scrollTo(0, 0)
    const e = document.querySelector('.judge-held'); if (!e) return null
    const r = e.getBoundingClientRect(), s = getComputedStyle(e)
    return { text: e.textContent, heading: e.previousElementSibling?.textContent ?? '', top: Math.round(r.top), bottom: Math.round(r.bottom), shown: r.height > 0 && s.visibility === 'visible' && s.display !== 'none' && Number(s.opacity) > 0, vh: innerHeight, piles: document.querySelectorAll('.judge-pile__card').length }
  })()`)
  check(
    `${where}: "${HELD_BACK}" visible under "Ask the Judge about" before the first card`,
    held && held.text === HELD_BACK && held.heading === 'Ask the Judge about' && held.shown && held.bottom <= held.vh && held.piles === 2,
    held ? `${held.top} to ${held.bottom} px of ${held.vh}` : 'missing',
  )
}

/** Every small card in the YES and NO piles: striped shows yellow and no blue, plain blue and no yellow. */
export async function pileColorCheck(page, check, where) {
  const yellow = CHALKBOARD.colors.primary
  const blue = CHALKBOARD.colors.secondary
  const cards = await page.evaluate(`[...document.querySelectorAll('.judge-pile__card canvas')].map((c) => {
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data, seen = new Set()
    for (let i = 0; i < d.length; i += 4) if (d[i + 3]) seen.add('#' + [d[i], d[i + 1], d[i + 2]].map((v) => v.toString(16).padStart(2, '0')).join(''))
    return { label: c.getAttribute('aria-label'), cssWidth: c.getBoundingClientRect().width, colors: [...seen] }
  })`)
  const wrong = cards.filter((c) => {
    const striped = c.label.startsWith('striped')
    return c.colors.includes(striped ? blue : yellow) || !c.colors.includes(striped ? yellow : blue)
  })
  check(`${where}: ${cards.length} pile cards (${cards[0]?.cssWidth} px wide): striped yellow, plain blue`, cards.length >= 2 && wrong.length === 0, wrong.map((c) => c.label).join('; '))
}

export async function askCards(page, cards) {
  for (const id of cards) {
    const before = await page.evaluate('document.querySelectorAll(".judge-card").length')
    const aria = `Ask about: ${cardLabel(cardById(id))}`
    await page.waitFor(`[...document.querySelectorAll('.judge-card')].some((b) => b.getAttribute('aria-label') === ${JSON.stringify(aria)} && !b.disabled)`)
    await page.evaluate(`[...document.querySelectorAll('.judge-card')].find((b) => b.getAttribute('aria-label') === ${JSON.stringify(aria)}).click()`)
    await page.waitFor(`document.querySelectorAll(".judge-card").length === ${before - 1}`)
    await sleep(100)
  }
}

/** "Call it", the theory (typed or skipped), the three answers, then the button that locks them. */
export async function callAndPredict(page, { theory, answers, practice }) {
  await clickButton(page, 'Call it')
  await page.waitFor('document.querySelector("#judge-theory")')
  if (theory) {
    await page.evaluate(`(() => { const t = document.querySelector('#judge-theory'); t.value = ${JSON.stringify(theory)}; t.dispatchEvent(new Event('input')) })()`)
    await clickButton(page, 'Next')
  } else await clickButton(page, 'Skip')
  await page.waitFor('document.querySelectorAll(".judge-final").length === 3')
  for (let i = 0; i < 3; i++) await page.evaluate(`document.querySelectorAll('.judge-final')[${i}].querySelector('${answers[i] ? '.btn--yes' : '.btn--no'}').click()`)
  await clickButton(page, practice ? 'Show the verdicts' : 'Lock my answers')
}

export const REASON_BUTTONS = ['I was sure', 'I had two theories and picked one', 'I guessed', 'See result']

/** At the reason question of a scored puzzle: the four buttons, and nothing derived from the answers anywhere. */
export async function reasonScreenCheck(page, check, where) {
  await page.waitFor('document.querySelector(".judge-reason")', 15_000)
  const s = await page.evaluate(`(() => ({
    buttons: [...document.querySelectorAll('.judge-reason button')].map((b) => b.textContent.trim()),
    question: document.querySelector('.judge-reason h2')?.textContent,
    text: document.body.innerText,
    stamps: document.querySelectorAll('.judge-final .stamp, .judge-ruling').length,
    shown: document.querySelectorAll('.judge-headline, .judge-result, .judge-misses, .share, .judge-useful, .judge-useful-button').length,
  }))()`)
  const leaks = [/correct\./, /still fit/, /The rule:/, /The Judge (raises|lets|is not)/, /You called after/, /\bRight\b|\bWrong\b/, /The Judge's Rule, day/].filter((re) => re.test(s.text))
  check(
    `${where}: answers locked, "Why did you call it when you did?" with the three answers and "See result", nothing revealed`,
    s.question === 'Why did you call it when you did?' && s.buttons.join('|') === REASON_BUTTONS.join('|') && s.stamps === 0 && s.shown === 0 && leaks.length === 0,
    leaks.map(String).join(', ') || `${s.buttons.length} buttons, ${s.stamps} stamps, ${s.shown} result parts`,
  )
}

/** The result as shown: the parts in page order, and their text. */
export async function readResult(page) {
  await page.waitFor('document.querySelector(".judge-headline") && document.querySelector(".judge-result")', 20_000)
  await sleep(150)
  return page.evaluate(`(() => {
    const s = document.querySelector('.judge-headline').closest('.judge-phase')
    const kind = (k) => k.classList.contains('judge-headline') ? 'headline' : k.classList.contains('judge-finals') ? 'finals' : k.classList.contains('judge-misses') ? 'misses'
      : k.classList.contains('judge-result') ? 'result' : k.classList.contains('share') ? 'share' : k.classList.contains('judge-useful-button') ? 'useful-button'
      : k.classList.contains('judge-useful') ? 'useful' : k.tagName === 'BUTTON' ? 'button: ' + k.textContent.trim() : k.tagName
    return {
      order: [...s.children].map(kind),
      headline: s.querySelector('.judge-headline').textContent,
      finals: [...s.querySelectorAll('.judge-final')].map((f) => [f.querySelector('.judge-final__guess')?.textContent, f.querySelector('.stamp__label')?.textContent, f.querySelector('.badge')?.textContent].join(' ')),
      misses: [...s.querySelectorAll('.judge-misses p')].map((p) => p.textContent),
      panel: [...s.querySelectorAll('.judge-result p')].map((p) => p.textContent),
      markup: s.querySelector('.judge-result').querySelectorAll('*:not(p)').length,
      share: s.querySelector('.share__line')?.textContent ?? null,
      text: document.body.innerText,
    }
  })()`)
}

/** What the result must show, from the puzzle, the cards asked and the answers. */
export function expectedResult(puzzle, { day, cards, answers, theory, practice }) {
  const asked = cards.map((card) => ({ card, yes: verdict(puzzle.rule, cardById(card)) }))
  const consistent = consistentRules(puzzle, asked).length
  const verdicts = puzzle.finals.map(([, yes]) => yes)
  const correct = verdicts.filter((v, i) => v === answers[i]).length
  const misses = puzzle.finals.flatMap(([card, yes], i) => (answers[i] === yes ? [] : [T.missSentence(cardById(card), answers[i], yes)]))
  const yn = (b) => (b ? 'YES' : 'NO')
  const finals = verdicts.map((v, i) => `You said ${yn(answers[i])} ${yn(v)} ${answers[i] === v ? 'Right' : 'Wrong'}`)
  const rule = `The rule: ${ruleWords(puzzle.rule)}.`
  const n = cards.length
  const panel = practice
    ? [rule, T.fitLine(consistent)]
    : [...(theory ? [`You said: ${theory}`] : []), rule, `You called after ${n} ${n === 1 ? 'card' : 'cards'}. ${T.fitLine(consistent)}`, T.judgeLine(correct === 3, consistent)]
  const u = !practice && consistent > 1 ? usefulCard(puzzle, asked, answers) : null
  const useful = u ? { title: T.usefulTitle(u), sentence: T.usefulSentence({ ...u, card: cardById(u.card) }), card: cardLabel(cardById(u.card)), yes: u.yes } : null
  const order = ['headline', 'finals', ...(misses.length ? ['misses'] : []), 'result', ...(practice ? ["button: Play today's puzzle"] : ['share', ...(useful ? ['useful-button'] : [])])]
  return { consistent, correct, headline: `${correct} of 3 correct.`, finals, misses, panel, share: practice ? null : T.shareLine(day, correct, n), useful, order }
}

/** Compares a shown result with the expected one; one check per part. */
export function resultChecks(check, where, shown, want) {
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)
  check(`${where}: parts in order (${want.order.join(', ')})`, same(shown.order, want.order), shown.order.join(', '))
  check(`${where}: headline "${want.headline}"`, shown.headline === want.headline, shown.headline)
  check(`${where}: each final card with the answer beside the Judge's verdict`, same(shown.finals, want.finals), shown.finals.join(' | '))
  check(`${where}: ${want.misses.length} miss sentence(s)`, same(shown.misses, want.misses), shown.misses.join(' | '))
  check(`${where}: ${want.panel.join(' / ')}`, same(shown.panel, want.panel) && shown.markup === 0, shown.panel.join(' / '))
  check(`${where}: share line ${want.share ? `"${want.share}"` : 'absent'}`, shown.share === want.share, String(shown.share))
  check(`${where}: no shortest proof shown`, !/shortest|proof/i.test(shown.text))
}

/** Presses "Show a useful card" and checks the panel against the expected card. */
export async function usefulCheck(page, check, where, want) {
  await clickButton(page, 'Show a useful card')
  await page.waitFor('document.querySelector(".judge-useful")', 15_000)
  const u = await page.evaluate(`(() => { const p = document.querySelector('.judge-useful'); return {
    title: p.querySelector('.judge-useful__title').textContent, sentence: p.querySelector('p').textContent,
    card: p.querySelector('canvas').getAttribute('aria-label'), stamp: p.querySelector('.stamp__label').textContent,
    button: !!document.querySelector('.judge-useful-button') } })()`)
  check(
    `${where}: useful card "${want.title}": ${want.sentence}`,
    u.title === want.title && u.sentence === want.sentence && u.card === want.card && u.stamp === (want.yes ? 'YES' : 'NO') && !u.button,
    `${u.title}: ${u.sentence} (${u.card}, ${u.stamp})`,
  )
  return u
}
