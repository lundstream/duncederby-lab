/**
 * Three runs of The Judge's Rule as given by the brief, each with a fresh synthetic identity in a
 * fresh browser, at 360 x 800 (touch, 2x) and at 1366 x 768 (mouse, 1x), through the admin day
 * override, so everything lands in the server's test partition:
 *
 *   1. the practice with A, G, C to a wrong call (H no, L yes, F no);
 *   2. day 1 with K, L, E (predictions H no, I yes, C no), reason answered, the useful card;
 *   3. day 1 with K, L, B, reason skipped: "Only one rule still fit."
 *
 * Before and after, it reads the real players' statistics and raw log and checks they did not
 * change. Usable against a local server or the deployed one:
 *
 *   LAB_ADMIN_TOKEN=<the server's token> node --experimental-strip-types scripts/verify-judge.mjs [baseUrl]
 *
 * The base URL may also come from LAB_SITE. Neither the token nor the address is printed or
 * written; screenshots go to .verify/judge/ (git-ignored). Exits 1 if any check fails.
 */
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { launch, sleep } from './lib/cdp.mjs'
import * as J from './lib/judge-steps.mjs'
import { pageErrors, redactor } from './lib/redact.mjs'

const { DAYS, PRACTICE } = await import('../experiments/judge-rule/puzzles.server.ts')

const base = (process.argv[2] ?? process.env.LAB_SITE ?? 'http://localhost:8091').replace(/\/+$/, '')
const token = process.env.LAB_ADMIN_TOKEN
if (!token) {
  console.error('Set LAB_ADMIN_TOKEN to the admin token of the server under test.')
  process.exit(2)
}
const outRoot = path.resolve('.verify', 'judge')
fs.mkdirSync(outRoot, { recursive: true })

const results = []
let viewport = ''
/** Everything printed or written goes through this: no token, no server address, no query strings. */
const redact = redactor(base, token)
const check = (name, ok, detail = '') => {
  const [n, d] = [redact(name), redact(detail)]
  results.push({ viewport, name: n, ok: !!ok })
  console.log(`${ok ? 'PASS' : 'FAIL'}  [${viewport}] ${n}${d && !ok ? `  (${d})` : ''}`)
}

/** The real players' data, as fingerprints: nothing here may change. */
async function liveFingerprint() {
  const headers = { 'x-lab-admin': token }
  const log = await fetch(`${base}/api/admin/log?partition=live`, { headers }).then((r) => (r.ok ? r.text() : Promise.reject(new Error(`log ${r.status}`))))
  const stats = await fetch(`${base}/api/admin/stats?partition=live`, { headers }).then((r) => (r.ok ? r.json() : Promise.reject(new Error(`stats ${r.status}`))))
  const { generatedAt: _g, today: _t, ...rest } = stats
  const hash = (s) => createHash('sha256').update(s).digest('hex').slice(0, 16)
  return { events: log.split('\n').filter(Boolean).length, log: hash(log), stats: hash(JSON.stringify(rest)) }
}

const VIEWPORTS = [
  { name: 'phone-360x800', width: 360, height: 800, dpr: 2, mobile: true },
  { name: 'desktop-1366x768', width: 1366, height: 768, dpr: 1, mobile: false },
]
const yn = (s) => s.split(' ').map((a) => a === 'yes')
const RIGHT = (p) => p.finals.map(([, yes]) => yes)

/** A fresh browser (own profile, so a new anonymous id from the server) on day 1 of the override. */
async function identity(vp) {
  const page = await launch({ width: vp.width, height: vp.height, dpr: vp.dpr, mobile: vp.mobile, reducedMotion: true })
  await page.goto(`${base}/?day=1&admin=${encodeURIComponent(token)}#/play/judge-rule`)
  await page.evaluate('document.fonts.ready.then(() => true)')
  await page.waitFor('document.querySelector(".judge-practice") && document.querySelector(".judge-card")', 20_000)
  await sleep(300)
  return page
}

async function shot(page, vp, name) {
  const h = await page.evaluate('Math.max(document.documentElement.scrollHeight, innerHeight)')
  await page.screenshot(path.join(outRoot, `${vp.name}-${name}.png`), { x: 0, y: 0, width: vp.width, height: Math.min(h, 4000) })
}

async function practice(page, where, run, expect) {
  await J.heldLineCheck(page, check, `${where} practice`)
  await J.askCards(page, run.cards)
  await J.pileColorCheck(page, check, `${where} practice`)
  await J.callAndPredict(page, { ...run, practice: true })
  const shown = await J.readResult(page)
  J.resultChecks(check, `${where} practice`, shown, J.expectedResult(PRACTICE, { ...run, day: 1, practice: true }))
  if (expect) check(`${where} practice: shows ${expect.map((t) => `"${t}"`).join(', ')}`, expect.every((t) => shown.text.includes(t)), expect.filter((t) => !shown.text.includes(t)).join(' | '))
  const buttons = await page.evaluate(`[...document.querySelectorAll('.judge-phase button')].map((b) => b.textContent.trim())`)
  check(`${where} practice: one button, "Play today's puzzle"; no reason question, share line or useful card`, buttons.join('|') === "Play today's puzzle", buttons.join('|'))
  return shown
}

async function dayOne(page, where, run, expect) {
  await J.clickButton(page, "Play today's puzzle")
  await page.waitFor('!document.querySelector(".judge-practice") && document.querySelector(".judge-card")')
  await J.heldLineCheck(page, check, `${where} day 1`)
  await J.askCards(page, run.cards)
  await J.pileColorCheck(page, check, `${where} day 1`)
  await J.callAndPredict(page, { ...run, practice: false })
  await J.reasonScreenCheck(page, check, `${where} day 1`)
  await J.clickButton(page, run.reason)
  const want = J.expectedResult(DAYS[1], { ...run, day: 1, practice: false })
  const shown = await J.readResult(page)
  J.resultChecks(check, `${where} day 1`, shown, want)
  check(`${where} day 1: shows ${expect.map((t) => `"${t}"`).join(', ')}`, expect.every((t) => shown.text.includes(t)), expect.filter((t) => !shown.text.includes(t)).join(' | '))
  return want
}

let before = null
try {
  before = await liveFingerprint()
  console.log(`Real players' log before: ${before.events} events.`)
} catch (e) {
  viewport = 'setup'
  check('the real-player statistics can be read', false, e.message)
}

for (const vp of VIEWPORTS) {
  viewport = vp.name
  const pages = []
  try {
    // 1. The practice with A, G, C to a wrong call.
    const one = await identity(vp)
    pages.push(one)
    await practice(one, 'run 1', { cards: ['A', 'G', 'C'], answers: yn('no yes no'), theory: null }, [
      '2 of 3 correct.',
      'You said NO to the striped triangle with one dot. The Judge said YES.',
      'The rule: striped.',
      '2 rules still fit.',
    ])
    await shot(one, vp, '1-practice-wrong-call')

    // 2. Day 1 with K, L, E: two rules still fit; the useful card would have settled it.
    const two = await identity(vp)
    pages.push(two)
    await practice(two, 'run 2', { cards: ['A', 'G'], answers: RIGHT(PRACTICE), theory: null })
    const want2 = await dayOne(two, 'run 2', { cards: ['K', 'L', 'E'], answers: yn('no yes no'), theory: 'two dots, <i>maybe</i> more', reason: 'I had two theories and picked one' }, [
      '3 of 3 correct.',
      'You said: two dots, <i>maybe</i> more',
      'The rule: exactly two dots.',
      'You called after 3 cards. 2 rules still fit.',
      'The Judge lets that one stand.',
      "The Judge's Rule, day 1: 3 of 3 after 3 cards.",
    ])
    await shot(two, vp, '2-day1-KLE-result')
    const u = await J.usefulCheck(two, check, 'run 2 day 1', want2.useful)
    check(
      'run 2 day 1: the useful card is B, NO, "A card that would have settled it"',
      u.card === 'striped triangle, 3 dots' && u.stamp === 'NO' && u.title === 'A card that would have settled it' && u.sentence === "This striped triangle has three dots. 'At least two dots' would approve it. The Judge rejected it.",
    )
    await shot(two, vp, '3-day1-KLE-useful')

    // 3. Day 1 with K, L, B: only one rule still fits; no useful card.
    const three = await identity(vp)
    pages.push(three)
    await practice(three, 'run 3', { cards: ['B'], answers: RIGHT(PRACTICE), theory: null })
    await dayOne(three, 'run 3', { cards: ['K', 'L', 'B'], answers: yn('no yes no'), theory: null, reason: 'See result' }, [
      '3 of 3 correct.',
      'You called after 3 cards. Only one rule still fit.',
      'The Judge raises an eyebrow.',
      "The Judge's Rule, day 1: 3 of 3 after 3 cards.",
    ])
    check('run 3 day 1: no "Show a useful card"', !(await three.evaluate('!!document.querySelector(".judge-useful-button, .judge-useful")')))
    await shot(three, vp, '4-day1-KLB-result')

    const ids = await Promise.all(pages.map((p) => p.evaluate('localStorage.getItem("duncederby-lab-id")')))
    check('three different anonymous ids, one per browser', new Set(ids).size === 3 && ids.every((id) => /^[0-9a-f]{32}$/.test(id ?? '')))
    for (const [i, p] of pages.entries()) {
      const other = p.requests.filter((u) => /^https?:/.test(u) && new URL(u).origin !== new URL(base).origin)
      const errors = pageErrors(p)
      check(`run ${i + 1}: no requests to other hosts, no console errors`, other.length === 0 && errors.length === 0, `${other.length} requests, ${errors.slice(0, 2).join(' | ')}`)
    }
  } catch (e) {
    check('the runs finished without an exception', false, e.message)
  } finally {
    for (const p of pages) await p.close()
  }
}

viewport = 'after'
if (before) {
  const after = await liveFingerprint()
  check(`the real players' log and statistics are unchanged (${after.events} events)`, after.log === before.log && after.stats === before.stats && after.events === before.events)
}

const failed = results.filter((r) => !r.ok)
fs.writeFileSync(path.join(outRoot, 'summary.json'), JSON.stringify({ at: new Date().toISOString(), passed: results.length - failed.length, failed: failed.length, results }, null, 2))
console.log(`\n${results.length - failed.length} of ${results.length} checks passed.`)
process.exit(failed.length ? 1 : 0)
