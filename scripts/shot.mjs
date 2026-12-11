// Quick look at one page: node scripts/shot.mjs <url> <out.png> [width] [height] [dpr]
// Screenshot goes to the given path (use .verify/, which is git-ignored). Prints console errors.
import { launch, sleep } from './lib/cdp.mjs'

const [url, out, width = '360', height = '800', dpr = '1'] = process.argv.slice(2)
if (!url || !out) {
  console.error('usage: node scripts/shot.mjs <url> <out.png> [width] [height] [dpr]')
  process.exit(2)
}
const page = await launch({ width: Number(width), height: Number(height), dpr: Number(dpr), mobile: Number(width) < 600 })
try {
  await page.goto(url)
  await page.evaluate('document.fonts.ready.then(() => true)')
  await sleep(600)
  await page.screenshot(out)
  if (page.errors.length) console.log(page.errors.join('\n'))
  else console.log('no console errors')
} finally {
  await page.close()
}
