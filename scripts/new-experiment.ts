/**
 * npm run new-experiment <id> [-- --next-day] [--title "Title"]
 *
 * Creates experiments/<id>/ with a working minimal experiment (pick one of two options a day) from
 * scripts/experiment-template/. It appears on the home screen and in the statistics without any
 * change to the shell. --next-day makes the outcome come the next day, with a results page.
 * Content is written for days 1 to LAB_DAYS (default 3).
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const templateDir = join(root, 'scripts', 'experiment-template')

const SAMPLE_QUESTIONS: Array<[string, [string, string]]> = [
  ['Tea or coffee?', ['Tea', 'Coffee']],
  ['Sea or mountains?', ['Sea', 'Mountains']],
  ['Morning or evening?', ['Morning', 'Evening']],
  ['Rain or snow?', ['Rain', 'Snow']],
  ['Left or right?', ['Left', 'Right']],
]

/** Keeps the lines between `//#if next-day` and `//#else` or `//#end` for next-day experiments only. */
export function preprocess(text: string, nextDay: boolean): string {
  const out: string[] = []
  let mode: 'all' | 'if' | 'else' = 'all'
  for (const line of text.split('\n')) {
    const t = line.trim()
    if (t === '//#if next-day') mode = 'if'
    else if (t === '//#else') mode = 'else'
    else if (t === '//#end') mode = 'all'
    else if (mode === 'all' || (mode === 'if' && nextDay) || (mode === 'else' && !nextDay)) out.push(line)
  }
  return out.join('\n')
}

export function titleFromId(id: string): string {
  const words = id.split('-').join(' ')
  return words.charAt(0).toUpperCase() + words.slice(1)
}

export function scaffold(id: string, options: { nextDay?: boolean; title?: string; days?: number } = {}): string[] {
  if (!/^[a-z][a-z0-9-]{1,40}$/.test(id)) throw new Error(`The id must be lower case letters, digits and dashes, starting with a letter: ${id}`)
  const dir = join(root, 'experiments', id)
  if (existsSync(dir)) throw new Error(`experiments/${id} already exists`)
  const title = options.title ?? titleFromId(id)
  const days = Math.max(1, options.days ?? 3)
  const dayLines = Array.from({ length: days }, (_, i) => {
    const [question, [a, b]] = SAMPLE_QUESTIONS[i % SAMPLE_QUESTIONS.length]!
    return `  ${i + 1}: { question: ${JSON.stringify(question)}, options: [${JSON.stringify(a)}, ${JSON.stringify(b)}] },`
  }).join('\n')
  mkdirSync(dir, { recursive: true })
  const written: string[] = []
  for (const name of readdirSync(templateDir).sort()) {
    if (!name.endsWith('.tpl')) continue
    const text = preprocess(readFileSync(join(templateDir, name), 'utf8'), options.nextDay === true)
      .replaceAll('__ID__', id)
      .replaceAll('__TITLE__', title.replaceAll("'", "\\'"))
      .replaceAll('__LABEL__', title.toLowerCase().replaceAll("'", "\\'"))
      .replace('__DAYS__', dayLines)
    const target = join(dir, name.slice(0, -'.tpl'.length))
    writeFileSync(target, text)
    written.push(`experiments/${id}/${name.slice(0, -'.tpl'.length)}`)
  }
  return written
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === join(process.argv[1])
if (isMain) {
  const args = process.argv.slice(2)
  const id = args.find((a) => !a.startsWith('--'))
  const titleAt = args.indexOf('--title')
  if (!id) {
    console.error('usage: npm run new-experiment <id> [-- --next-day] [--title "Title"]')
    process.exit(2)
  }
  try {
    const files = scaffold(id, {
      nextDay: args.includes('--next-day'),
      title: titleAt >= 0 ? args[titleAt + 1] : undefined,
      days: Number(process.env.LAB_DAYS ?? 3) || 3,
    })
    console.log(`Created ${files.length} files:\n${files.map((f) => `  ${f}`).join('\n')}`)
    console.log(`\nNext: npx vitest run experiments/${id}, then npm run dev. See docs/adding-an-experiment.md.`)
  } catch (e) {
    console.error((e as Error).message)
    process.exit(1)
  }
}
