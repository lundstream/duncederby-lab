/** Types for the small CDP driver in cdp.mjs. */
export interface Page {
  errors: string[]
  requests: string[]
  send(method: string, params?: object): Promise<unknown>
  evaluate(expression: string): Promise<unknown>
  goto(url: string): Promise<void>
  waitFor(expression: string, timeoutMs?: number): Promise<void>
  key(key: string, options?: { shift?: boolean }): Promise<void>
  mouse(type: string, x: number, y: number, button?: string): Promise<void>
  touch(type: string, x: number, y: number): Promise<void>
  screenshot(file: string, clip?: { x: number; y: number; width: number; height: number }): Promise<void>
  setReducedMotion(reduced: boolean): Promise<unknown>
  close(): Promise<void>
}

export function launch(options?: { width?: number; height?: number; dpr?: number; mobile?: boolean; reducedMotion?: boolean }): Promise<Page>
export function sleep(ms: number): Promise<void>
