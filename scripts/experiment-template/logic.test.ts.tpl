/** Tests through the real shell (temporary data, settable clock). Run: npx vitest run experiments/__ID__ */
import { afterEach, describe, expect, it } from 'vitest'
import { definitionProblems } from '../../src/shared/contract.ts'
import { testLab } from '../../src/server/testing.ts'
import experiment from './index.ts'

const labs: Array<ReturnType<typeof testLab>> = []
afterEach(() => {
  for (const l of labs.splice(0)) l.cleanup()
})

describe('__TITLE__', () => {
  it('is a complete definition', () => {
    expect(definitionProblems(experiment, '__ID__', 3)).toEqual([])
  })

  it('takes one pick per day', async () => {
    const lab = testLab([experiment])
    labs.push(lab)
    const p = lab.player('a')
    const opened = await p.open<{ options: string[] }>('__ID__')
    const option = opened.body.view.options[0]
    expect((await p.act<{ pick: string }>('__ID__', { option })).body.view.pick).toBe(option)
    expect((await p.act('__ID__', { option })).status).toBe(400)
  })
//#if next-day

  it('shows the results the next day only', async () => {
    const lab = testLab([experiment])
    labs.push(lab)
    const p = lab.player('a')
    const opened = await p.open<{ options: string[] }>('__ID__')
    await p.act('__ID__', { option: opened.body.view.options[1] })
    expect((await p.results('__ID__')).status).toBe(404)
    lab.setNow('2026-12-13T09:00:00Z')
    expect((await p.results<{ own: string }>('__ID__')).body.view.own).toBe(opened.body.view.options[1])
  })
//#end
})
