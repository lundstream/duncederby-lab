/** What the browser sees of Think Like Everyone Else: shared by the server logic and the screens. */

export interface PictureRef {
  id: string
  label: string
}

export interface VoteView {
  day: number
  pictures: PictureRef[]
  /** The player's own vote, once cast. */
  pick: string | null
}

export interface TallyView {
  /** The day the tally is about. */
  day: number
  pictures: Array<PictureRef & { votes: number }>
  total: number
  /** Ids with the most votes; ties share the win. Empty when nobody voted. */
  winners: string[]
  /** The player's own vote that day, if any. */
  own: string | null
}
