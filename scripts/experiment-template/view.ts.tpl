/** What the browser sees: shared by the server logic and the screens. */

export interface PickView {
  day: number
  question: string
  options: string[]
  /** The player's pick, once made. */
  pick: string | null
}
//#if next-day

export interface ResultsView {
  day: number
  question: string
  counts: Array<{ option: string; picks: number }>
  own: string | null
}
//#end
