/**
 * The share helper: copies a one-line result and logs that it was copied. The line comes from the
 * experiment, which builds it from the outcome only, so it never reveals the day's answer.
 * Shows the line in a box as well, so it can be copied by hand where the clipboard is blocked.
 */
import { logEvent } from '../api.ts'
import { h } from './dom.ts'

export function shareBox(exp: string, line: string): HTMLElement {
  const text = h('p', { class: 'share__line' }, line)
  const status = h('p', { class: 'share__status muted', role: 'status' })
  const button = h(
    'button',
    {
      class: 'btn btn--secondary',
      type: 'button',
      onclick: async () => {
        let copied = false
        try {
          await navigator.clipboard.writeText(line)
          copied = true
        } catch {
          const range = document.createRange()
          range.selectNodeContents(text)
          const sel = getSelection()
          sel?.removeAllRanges()
          sel?.addRange(range)
        }
        status.textContent = copied ? 'Copied.' : 'Selected. Copy it from here.'
        void logEvent(exp, 'share-copied', { line, clipboard: copied })
      },
    },
    'Copy result',
  )
  return h('div', { class: 'share panel panel--inset' }, text, button, status)
}
