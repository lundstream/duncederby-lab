/**
 * The content of each test day, 1 to LAB_DAYS. Server only: the browser never receives this file,
 * only what the view shows. Put answers and secrets here.
 */
export interface DayContent {
  question: string
  options: [string, string]
}

const days: Record<number, DayContent> = {
__DAYS__
}

export default days
