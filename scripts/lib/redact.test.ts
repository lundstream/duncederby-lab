import { describe, expect, it } from 'vitest'
import { pageErrors, redactor } from './redact.mjs'

// Made-up values: a reserved test domain and a token that is not one.
const BASE = 'http://lab.example.invalid:9999'
const TOKEN = 'not-a-real-token-but-long-enough'

describe('the browser scripts never print the address or the token', () => {
  const redact = redactor(BASE, TOKEN)

  it('removes the token, the address and query strings from a browser message', () => {
    const message = `The header has been ignored. ${BASE}/?day=1&admin=${TOKEN}#/play/x`
    const out = redact(message)
    expect(out).not.toContain(TOKEN)
    expect(out).not.toContain('example.invalid')
    expect(out).not.toContain('admin=')
    expect(out).toBe('The header has been ignored. <site>/?<query>#/play/x')
  })

  it('also catches the token and the host on their own', () => {
    expect(redact(`token ${TOKEN} at lab.example.invalid:9999`)).toBe('token <token> at <site>')
    expect(redact(undefined)).toBe('')
  })

  it('leaves out only the plain-HTTP origin warning from console errors', () => {
    const errors = ["The Cross-Origin-Opener-Policy header has been ignored, because the URL's origin was untrustworthy.", 'TypeError: x is undefined']
    expect(pageErrors({ errors })).toEqual(['TypeError: x is undefined'])
  })
})
