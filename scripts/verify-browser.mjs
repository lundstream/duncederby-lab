/**
 * The browser pass: three simulated players over all three test days (and the days before and
 * after), at 360 x 800 (touch, 2x) and at 1366 x 768 (mouse, 1x), through the admin day override.
 *
 *   LAB_ADMIN_TOKEN=<the server's token> npm run verify:browser -- [baseUrl]   (default http://localhost:8091)
 *
 * Everything runs in the server's test partition, never with real players. Screenshots and a JSON
 * summary go to .verify/browser/ (git-ignored). Exits 1 if any check fails. The token is read from
 * the environment and never printed or written.
 *
 * This is verification tooling, not shell: it knows the two experiments of the first test and
 * plays them by name. New experiments are covered by `npm run test:scaffold`.
 */
import fs from 'node:fs'
import path from 'node:path'
import { launch, sleep } from './lib/cdp.mjs'
import * as J from './lib/judge-steps.mjs'
import { pageErrors, redactor } from './lib/redact.mjs'

const { DAYS, PRACTICE } = await import('../experiments/judge-rule/puzzles.server.ts')
const { PICTURE_DAYS } = await import('../experiments/think-alike/pictures.ts')
const { CHALKBOARD } = await import('../src/profile/palettes.ts')

const base = (process.argv[2] ?? 'http://localhost:8091').replace(/\/+$/, '')
const token = process.env.LAB_ADMIN_TOKEN
if (!token) {
  console.error('Set LAB_ADMIN_TOKEN to the admin token of the server under test.')
  process.exit(2)
}
const origin = new URL(base).origin
const outRoot = path.resolve('.verify', 'browser')
fs.mkdirSync(outRoot, { recursive: true })
const PALETTE = new Set(Object.values(CHALKBOARD.colors))

const results = []
let viewport = ''
/** Everything printed or written goes through this: no token, no server address, no query strings. */
const redact = redactor(base, token)
const check = (name, ok, detail = '') => {
  const [n, d] = [redact(name), redact(detail)]
  results.push({ viewport, name: n, ok: !!ok, detail: d })
  console.log(`${ok ? 'PASS' : 'FAIL'}  [${viewport}] ${n}${d ? `  (${d})` : ''}`)
}

const VIEWPORTS = [
  { name: 'phone-360x800', width: 360, height: 800, dpr: 2, mobile: true },
  { name: 'desktop-1366x768', width: 1366, height: 768, dpr: 1, mobile: false },
]

const label = (id) => PICTURE_DAYS[1].concat(PICTURE_DAYS[2], PICTURE_DAYS[3]).find((p) => p.id === id).label

/* ---------- admin API (test partition) ---------- */

async function votesInTestPartition() {
  const r = await fetch(`${base}/api/admin/stats?partition=test`, { headers: { 'x-lab-admin': token } })
  if (!r.ok) throw new Error(`statistics API answered ${r.status}`)
  const report = await r.json()
  const counts = {}
  for (const s of report.sections) {
    for (const b of s.blocks) {
      if (b.kind === 'table' && b.caption === 'Votes per picture') for (const [day, lab, n] of b.rows) counts[`${day}|${lab}`] = n
    }
  }
  return counts
}

/* ---------- one simulated player = one browser with its own storage ---------- */

async function player(name, vp, reducedMotion) {
  const page = await launch({ width: vp.width, height: vp.height, dpr: vp.dpr, mobile: vp.mobile, reducedMotion })
  return { name, page, id: null, vp }
}

const url = (day, hash = '') => `${base}/?day=${day}&admin=${encodeURIComponent(token)}#/${hash}`

async function shot(p, file) {
  const dir = path.join(outRoot, p.vp.name)
  const h = await p.page.evaluate('Math.max(document.documentElement.scrollHeight, innerHeight)')
  await p.page.screenshot(path.join(dir, `${file}.png`), { x: 0, y: 0, width: p.vp.width, height: Math.min(h, 4000) })
}

/** Layout and art checks on whatever is on screen. */
async function screenChecks(p, where) {
  const overflow = await p.page.evaluate('document.documentElement.scrollWidth - innerWidth')
  check(`${where}: no horizontal overflow`, overflow <= 0, `${overflow} px`)
  const probe = await p.page.evaluate(`(() => {
    const off = {}; let canvases = 0, bad = 0
    for (const c of document.querySelectorAll('canvas')) {
      canvases++
      const cssW = parseFloat(c.style.width), dpr = devicePixelRatio
      if (Math.abs(cssW * dpr - c.width) > 0.01) bad++
      const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data
      for (let i = 0; i < d.length; i += 4) {
        if (d[i + 3] === 0) continue
        const h = '#' + [d[i], d[i + 1], d[i + 2]].map((v) => v.toString(16).padStart(2, '0')).join('') + (d[i + 3] === 255 ? '' : '/' + d[i + 3])
        off[h] = (off[h] || 0) + 1
      }
    }
    return { canvases, bad, colors: off }
  })()`)
  const offPalette = Object.keys(probe.colors).filter((c) => !PALETTE.has(c))
  check(`${where}: ${probe.canvases} pixel canvases use Chalkboard colors only, at whole device pixels`, offPalette.length === 0 && probe.bad === 0, offPalette.slice(0, 4).join(', '))
}

async function readHome(p, day) {
  await p.page.goto(url(day))
  await p.page.evaluate('document.fonts.ready.then(() => true)')
  await p.page.waitFor('document.querySelector(".home-header")')
  p.id = await p.page.evaluate('localStorage.getItem("duncederby-lab-id")')
  return p.page.evaluate(`[...document.querySelectorAll('.home-action')].map((a) => ({ exp: a.dataset.exp, kind: a.dataset.kind, state: a.dataset.state, label: a.querySelector('.home-action__label').textContent, badge: a.querySelector('.badge').textContent }))`)
}

function expectedOrder(id) {
  const ids = ['judge-rule', 'think-alike']
  const k = Number.parseInt(id.slice(-8), 16) % 2
  return [...ids.slice(k), ...ids.slice(0, k)]
}

async function clickHome(p, exp, kind) {
  await p.page.evaluate(`document.querySelector('.home-action[data-exp="${exp}"][data-kind="${kind}"]').click()`)
}

const clickButton = (p, text) => J.clickButton(p.page, text)

/**
 * Plays the open Judge run and checks each step: the held-back line before the first card, the
 * pile colours, the reason question before anything is revealed (scored puzzles), the result part
 * by part, and the brief's own sentences given in `expect`.
 */
async function judgeRun(p, where, puzzle, run, expect = []) {
  await J.heldLineCheck(p.page, check, where)
  await J.askCards(p.page, run.cards)
  await J.pileColorCheck(p.page, check, where)
  if (run.shots) await shot(p, `${run.shots}-1-asked`)
  await J.callAndPredict(p.page, run)
  if (!run.practice) {
    await J.reasonScreenCheck(p.page, check, where)
    if (run.shots) await shot(p, `${run.shots}-2-reason`)
    await clickButton(p, run.reason)
  }
  const want = J.expectedResult(puzzle, run)
  const shown = await J.readResult(p.page)
  J.resultChecks(check, where, shown, want)
  if (expect.length) check(`${where}: shows ${expect.map((t) => `"${t}"`).join(', ')}`, expect.every((t) => shown.text.includes(t)), expect.filter((t) => !shown.text.includes(t)).join(' | '))
  return want
}

async function playJudge(p, day, plan) {
  await clickHome(p, 'judge-rule', 'play')
  await p.page.waitFor('document.querySelector(".judge-bench")')
  await sleep(300)
  const practice = await p.page.evaluate('!!document.querySelector(".judge-practice")')
  check(`day ${day} ${p.name}: practice ${plan.expectPractice ? 'shown' : 'not shown'}`, practice === plan.expectPractice)
  if (plan.shots) await shot(p, `${plan.shots}-0-start`)
  if (practice) {
    const pr = plan.practice ?? { cards: ['A', 'G'], answers: PRACTICE.finals.map(([, yes]) => yes), expect: [] }
    await judgeRun(p, `day ${day} ${p.name} practice`, PRACTICE, { day, practice: true, cards: pr.cards, answers: pr.answers, theory: null }, pr.expect)
    if (plan.shots) await shot(p, `${plan.shots}-practice-done`)
    if (plan.stopAfterPractice) return
    await clickButton(p, "Play today's puzzle")
    await p.page.waitFor('!document.querySelector(".judge-practice") && document.querySelector(".judge-card")')
  }
  await screenChecks(p, `day ${day} ${p.name} Judge puzzle`)
  const puzzle = DAYS[day]
  const right = puzzle.finals.map(([, yes]) => yes)
  const run = { day, practice: false, cards: plan.cards, answers: plan.right ? right : right.map((y) => !y), theory: plan.theory, reason: plan.reason, shots: plan.shots }
  const want = await judgeRun(p, `day ${day} ${p.name}`, puzzle, run, plan.expect)
  await clickButton(p, 'Copy result')
  await p.page.waitFor('document.querySelector(".share__status").textContent.length > 0')
  if (plan.useful) await J.usefulCheck(p.page, check, `day ${day} ${p.name}`, want.useful)
  if (plan.shots) await shot(p, `${plan.shots}-3-result`)
  await screenChecks(p, `day ${day} ${p.name} Judge result`)
}

async function vote(p, day, pictureId, shots) {
  await clickHome(p, 'think-alike', 'play')
  await p.page.waitFor('document.querySelector(".vote-grid")')
  await sleep(200)
  if (shots) await shot(p, `${shots}-grid`)
  await screenChecks(p, `day ${day} ${p.name} vote grid`)
  const lab = label(pictureId)
  await p.page.evaluate(`[...document.querySelectorAll('.vote-tile')].find((t) => t.querySelector('.vote-tile__label').textContent === ${JSON.stringify(lab)}).click()`)
  await clickButton(p, `Vote for ${lab}`)
  await p.page.waitFor('document.querySelector(".vote-done")')
  const text = await p.page.evaluate('document.querySelector(".vote-done").textContent')
  check(`day ${day} ${p.name}: vote for ${lab} is final, tally hidden`, text.includes(`Your vote: ${lab}.`) && text.includes('The tally opens tomorrow.') && !/\d+ votes?/.test(text), text)
  if (shots) await shot(p, `${shots}-voted`)
}

async function openTally(p, day, expected, verdict, shots) {
  await clickHome(p, 'think-alike', 'results')
  await p.page.waitFor('document.querySelector(".tally")')
  await sleep(200)
  const rows = await p.page.evaluate(`[...document.querySelectorAll('.tally__row')].map((r) => ({ label: r.querySelector('.tally__head span').textContent, votes: Number(r.querySelector('.tally__count').textContent), winner: r.classList.contains('is-winner'), own: r.classList.contains('is-own') }))`)
  const shown = Object.fromEntries(rows.map((r) => [r.label, r.votes]))
  const mismatch = Object.entries(expected.counts).filter(([lab, n]) => shown[lab] !== n)
  check(`day ${day} ${p.name}: tally of day ${day - 1} shows nine pictures with the expected counts`, rows.length === 9 && mismatch.length === 0, mismatch.map(([l, n]) => `${l} ${shown[l]} != ${n}`).join(', '))
  const max = Math.max(...rows.map((r) => r.votes))
  check(`day ${day} ${p.name}: winners marked (ties share)`, rows.every((r) => r.winner === (max > 0 && r.votes === max)))
  check(`day ${day} ${p.name}: own pick marked`, rows.filter((r) => r.own).map((r) => r.label).join() === (expected.own ? label(expected.own) : ''))
  const text = await p.page.evaluate('document.querySelector(".tally-verdict").textContent')
  check(`day ${day} ${p.name}: "${verdict}"`, text === verdict, text)
  if (shots) await shot(p, `${shots}-tally`)
  await screenChecks(p, `day ${day} ${p.name} tally`)
}

function expectTally(baseline, day, mine, own) {
  const counts = {}
  for (const pic of PICTURE_DAYS[day]) counts[pic.label] = (baseline[`${day}|${pic.label}`] ?? 0) + mine.filter((m) => m === pic.id).length
  return { counts, own }
}

/* ---------- the run ---------- */

for (const vp of VIEWPORTS) {
  viewport = vp.name
  fs.mkdirSync(path.join(outRoot, vp.name), { recursive: true })
  const baseline = await votesInTestPartition()
  // p1 plays with normal motion (the reveal animation); p2 and p3 with reduced motion.
  const [p1, p2, p3] = [await player('p1', vp, false), await player('p2', vp, true), await player('p3', vp, true)]
  const all = [p1, p2, p3]
  try {
    /* Day 0: before the test */
    const soon = await readHome(p2, 0)
    const soonText = await p2.page.evaluate('document.querySelector(".home-status").textContent')
    check('day 0: "Opens soon." and nothing to do', soonText === 'Opens soon.' && soon.length === 0, soonText)
    await shot(p2, 'day0-p2-home')

    /* Day 1 */
    for (const p of all) {
      const h = await readHome(p, 1)
      check(`day 1 ${p.name}: two separate actions in the player's order, nothing started`, h.map((a) => a.exp).join() === expectedOrder(p.id).join() && h.every((a) => a.state === 'none'), h.map((a) => `${a.label}: ${a.badge}`).join('; '))
    }
    await shot(p1, 'day1-p1-home')
    await screenChecks(p1, 'day 1 home')
    // p1: several rules still fit after K and F, a theory with markup in it, the useful card.
    await playJudge(p1, 1, {
      expectPractice: true,
      cards: ['K', 'F'],
      right: true,
      theory: 'exactly <b>two</b> dots',
      reason: 'I was sure',
      useful: true,
      expect: ['3 of 3 correct.', 'You said: exactly <b>two</b> dots', '4 rules still fit.', 'The Judge lets that one stand.', "The Judge's Rule, day 1: 3 of 3 after 2 cards."],
      shots: 'day1-p1-judge',
    })
    await readHome(p1, 1)
    await vote(p1, 1, 'mug', 'day1-p1-vote')
    await readHome(p2, 1)
    await vote(p2, 1, 'mug', null)
    await readHome(p3, 1)
    // p3: the practice to a wrong call, then leaves.
    await playJudge(p3, 1, {
      expectPractice: true,
      stopAfterPractice: true,
      practice: {
        cards: ['A', 'G', 'C'],
        answers: [false, true, false],
        expect: ['2 of 3 correct.', 'You said NO to the striped triangle with one dot. The Judge said YES.', 'The rule: striped.', '2 rules still fit.'],
      },
      shots: 'day1-p3-judge',
    })
    await readHome(p3, 1)
    await vote(p3, 1, 'lamp', null)
    const states1 = {}
    for (const p of all) states1[p.name] = Object.fromEntries((await readHome(p, 1)).map((a) => [a.exp, a.badge]))
    const want1 = { p1: ['Done', 'Voted'], p2: ['Not started', 'Voted'], p3: ['In progress', 'Voted'] }
    check(
      'day 1: home states (p1 Done/Voted, p2 Not started/Voted, p3 In progress/Voted)',
      Object.entries(want1).every(([n, [j, v]]) => states1[n]['judge-rule'] === j && states1[n]['think-alike'] === v),
      JSON.stringify(states1),
    )
    await shot(p3, 'day1-p3-home')

    /* Day 2 */
    let h = await readHome(p1, 2)
    check('day 2 p1: today\'s two actions, then "Yesterday\'s tally" not opened', h.length === 3 && h[2].kind === 'results' && h[2].label === "Yesterday's tally" && h[2].state === 'unopened', h.map((a) => `${a.label}: ${a.badge}`).join('; '))
    await shot(p1, 'day2-p1-home')
    await openTally(p1, 2, expectTally(baseline, 1, ['mug', 'mug', 'lamp'], 'mug'), 'You thought like everyone else.', 'day2-p1')
    await readHome(p1, 2)
    // p1: every prediction wrong, the reason skipped, the useful card.
    await playJudge(p1, 2, {
      expectPractice: false,
      cards: ['L'],
      right: false,
      theory: null,
      reason: 'See result',
      useful: true,
      expect: ['0 of 3 correct.', '2 rules still fit.', 'The Judge is not impressed.', "The Judge's Rule, day 2: 0 of 3 after 1 card."],
      shots: 'day2-p1-judge',
    })
    await readHome(p1, 2)
    await vote(p1, 2, 'kettle', 'day2-p1-vote')
    await readHome(p2, 2)
    await openTally(p2, 2, expectTally(baseline, 1, ['mug', 'mug', 'lamp'], 'mug'), 'You thought like everyone else.', null)
    await readHome(p3, 2)
    await openTally(p3, 2, expectTally(baseline, 1, ['mug', 'mug', 'lamp'], 'lamp'), 'You did not think like everyone else.', 'day2-p3')
    await readHome(p3, 2)
    // p3: only one rule left, so no useful card.
    await playJudge(p3, 2, {
      expectPractice: false,
      cards: ['B', 'D', 'I', 'L'],
      right: true,
      theory: 'striped squares',
      reason: 'I had two theories and picked one',
      expect: ['You called after 4 cards. Only one rule still fit.', 'The Judge raises an eyebrow.'],
      shots: null,
    })
    await readHome(p3, 2)
    await vote(p3, 2, 'pan', null)
    h = await readHome(p1, 2)
    check('day 2 p1: tally now "Opened"', h.find((a) => a.kind === 'results')?.badge === 'Opened')

    /* Day 3: p1 votes without opening the tally; p3 opens it and votes; p2 only visits */
    await readHome(p1, 3)
    await vote(p1, 3, 'cat', null)
    await readHome(p1, 3)
    await playJudge(p1, 3, {
      expectPractice: false,
      cards: ['A', 'C', 'H'],
      right: true,
      theory: 'triangles',
      reason: 'I guessed',
      expect: ['Only one rule still fit.', 'The Judge raises an eyebrow.'],
      shots: 'day3-p1-judge',
    })
    await readHome(p2, 3)
    await shot(p2, 'day3-p2-home')
    await readHome(p3, 3)
    await openTally(p3, 3, expectTally(baseline, 2, ['kettle', 'pan'], 'pan'), 'You thought like everyone else.', null)
    await readHome(p3, 3)
    await vote(p3, 3, 'owl', 'day3-p3-vote')

    /* Day 4: after the test */
    h = await readHome(p1, 4)
    const overText = await p1.page.evaluate('document.querySelector(".home-status").textContent')
    check('day 4: "The test is over, thank you." with only "The last tally"', overText === 'The test is over, thank you.' && h.length === 1 && h[0].label === 'The last tally', `${overText} ${h.map((a) => a.label).join()}`)
    await shot(p1, 'day4-p1-home')
    await openTally(p1, 4, expectTally(baseline, 3, ['cat', 'owl'], 'cat'), 'You thought like everyone else.', 'day4-p1')
    await readHome(p2, 4)
    await openTally(p2, 4, expectTally(baseline, 3, ['cat', 'owl'], null), 'You did not vote that day.', 'day4-p2')

    /* The statistics page, test partition */
    const stats = await player('admin', vp, true)
    all.push(stats)
    await stats.page.goto(`${base}/stats/?admin=${encodeURIComponent(token)}&partition=test`)
    await stats.page.waitFor('document.querySelector("#section-shell") && document.querySelector("#section-judge-rule") && document.querySelector("#section-think-alike")', 15_000)
    const rows = await stats.page.evaluate(`[...document.querySelectorAll('#section-shell table')].at(-1).querySelectorAll('tbody tr').length`)
    const cells = await stats.page.evaluate(`Object.fromEntries([...[...document.querySelectorAll('#section-shell table')].at(-1).querySelectorAll('tbody tr')].map((r) => [r.cells[0].textContent, [...r.cells].slice(2).map((c) => c.textContent)]))`)
    const p2Row = cells[p2.id.slice(0, 8)]
    check('statistics: one row per player, with p2 "visited only" on day 3', rows >= 3 && p2Row?.[2] === 'visited only', JSON.stringify(p2Row))
    const p1Row = cells[p1.id.slice(0, 8)]
    check('statistics: p1 row shows day 2 tally opened and both games finished', !!p1Row && p1Row[1].includes('Tally: opened') && p1Row[1].includes('Judge puzzle: finished') && p1Row[1].includes('Vote: finished'), JSON.stringify(p1Row))
    await shot(stats, 'stats-test-partition')

    for (const p of [p1, p2, p3]) {
      const stored = await p.page.evaluate('({ cookie: document.cookie, local: Object.keys(localStorage), session: Object.keys(sessionStorage) })')
      check(
        `${p.name}: no cookie; browser storage holds only the anonymous id`,
        stored.cookie === '' && stored.local.join() === 'duncederby-lab-id' && stored.session.length === 0,
        JSON.stringify(stored),
      )
    }
    for (const p of all) {
      const third = p.page.requests.filter((u) => /^https?:/.test(u) && new URL(u).origin !== origin)
      check(`${p.name}: no requests to other hosts`, third.length === 0, third.slice(0, 3).join(', '))
      check(`${p.name}: no console errors`, pageErrors(p.page).length === 0, pageErrors(p.page).slice(0, 3).join(' | '))
    }
  } catch (e) {
    check('the run finished without an exception', false, e.message)
  } finally {
    for (const p of all) await p.page.close()
  }
}

const failed = results.filter((r) => !r.ok)
fs.writeFileSync(path.join(outRoot, 'summary.json'), JSON.stringify({ at: new Date().toISOString(), passed: results.length - failed.length, failed: failed.length, results }, null, 2))
console.log(`\n${results.length - failed.length} of ${results.length} checks passed.`)
process.exit(failed.length ? 1 : 0)
