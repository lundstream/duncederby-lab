/** A tiny DOM builder. No framework: the screens are small and re-rendered by hand. */

type Child = Node | string | number | null | undefined | false
type Props = Record<string, unknown>

/**
 * h('button', { class: 'btn', onclick: fn, 'aria-label': 'x' }, 'Text')
 * `class` sets className, `on<event>` adds a listener, `aria-*`, `data-*`, `role`, `for` and
 * `hidden` become attributes, everything else is assigned as a property.
 */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Props | null = null, ...children: Child[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag)
  if (props) {
    for (const [k, v] of Object.entries(props)) {
      if (v === undefined || v === null || v === false) continue
      if (k === 'class') el.className = String(v)
      else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v as EventListener)
      else if (k.startsWith('aria-') || k.startsWith('data-') || k === 'role' || k === 'for' || k === 'hidden') {
        el.setAttribute(k, v === true ? '' : String(v))
      } else (el as unknown as Record<string, unknown>)[k] = v
    }
  }
  append(el, ...children)
  return el
}

export function append(el: Element, ...children: Child[]): void {
  for (const c of children) {
    if (c === null || c === undefined || c === false) continue
    el.append(typeof c === 'number' ? String(c) : c)
  }
}

/** Replaces everything inside an element. */
export function mount(root: Element, ...children: Child[]): void {
  root.replaceChildren()
  append(root, ...children)
}

export const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))

export function reducedMotion(): boolean {
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
}
