/** Same rule as the grader: letters and digits, joined by an apostrophe or a hyphen, count as one word. */
const WORD = /[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu

export function countWords(text: string) {
  return text.match(WORD)?.length ?? 0
}

export function formatClock(totalSeconds: number) {
  const safe = Math.max(0, Math.floor(totalSeconds))
  return `${String(Math.floor(safe / 60)).padStart(2, '0')}:${String(safe % 60).padStart(2, '0')}`
}

/** The parts a free essay is written in, in order. Task 1 has an overview; Task 2 ends with a conclusion. */
export function essaySections(task: 'TASK_1' | 'TASK_2' | null) {
  return task === 'TASK_2' ? ['Introduction', 'Body 1', 'Body 2', 'Conclusion'] : ['Introduction', 'Overview', 'Body 1', 'Body 2']
}

/** The essay the grader receives: one paragraph per non-empty part. */
export function joinSections(texts: string[]) {
  return texts.map((text) => text.trim()).filter(Boolean).join('\n\n')
}

export type GuideBlock = { kind: 'heading' | 'paragraph' | 'bullet'; text: string }

/** The guide is stored as light Markdown: `## ` headings, `- ` bullets and plain paragraphs. */
export function parseGuide(markdown: string | null): GuideBlock[] {
  if (!markdown) return []
  return markdown.split('\n').map((line) => line.trim()).filter(Boolean).map((line): GuideBlock => {
    if (line.startsWith('## ')) return { kind: 'heading', text: line.slice(3) }
    if (line.startsWith('- ')) return { kind: 'bullet', text: line.slice(2) }
    return { kind: 'paragraph', text: line }
  })
}

/** Splits `**bold**` runs so a guide line can be drawn without raw HTML. */
export function boldRuns(text: string): Array<{ text: string; bold: boolean }> {
  return text.split(/(\*\*[^*]+\*\*)/).filter(Boolean).map((part) => (
    part.startsWith('**') && part.endsWith('**') ? { text: part.slice(2, -2), bold: true } : { text: part, bold: false }
  ))
}

const LINKING_WORDS = ['overall', 'however', 'whereas', 'while', 'in contrast', 'by contrast', 'moreover', 'furthermore', 'in addition',
  'therefore', 'as a result', 'for example', 'for instance', 'in conclusion', 'although', 'nevertheless', 'firstly', 'secondly', 'finally', 'on the other hand']

const STOP_WORDS = new Set(['the', 'a', 'an', 'and', 'of', 'to', 'in', 'is', 'was', 'were', 'are', 'that', 'it', 'for', 'on', 'with', 'as', 'by', 'at', 'from', 'this', 'be', 'or', 'but', 'its', 'their', 'than', 'which', 'have', 'has', 'had', 'also', 'more', 'most'])

export interface EssayMetrics {
  words: number
  paragraphs: number
  wordsPerSentence: number
  linking: Array<{ word: string; count: number }>
  linkingTotal: number
  mostRepeated: { word: string; count: number } | null
}

/** Numbers measured from the text itself, without the grader. */
export function measureEssay(text: string): EssayMetrics {
  const lower = text.toLowerCase()
  const words = countWords(text)
  const sentences = text.split(/[.!?]+(?:\s|$)/).filter((part) => countWords(part) > 0).length
  const linking = LINKING_WORDS
    .map((word) => ({ word, count: lower.match(new RegExp(`\\b${word}\\b`, 'g'))?.length ?? 0 }))
    .filter((item) => item.count > 0)
    .sort((a, b) => b.count - a.count)
  const counts = new Map<string, number>()
  for (const word of lower.match(WORD) ?? []) {
    if (word.length < 4 || STOP_WORDS.has(word) || /^\d/.test(word)) continue
    counts.set(word, (counts.get(word) ?? 0) + 1)
  }
  const [top] = [...counts.entries()].sort((a, b) => b[1] - a[1])
  return {
    words,
    paragraphs: text.split(/\n\s*\n/).filter((part) => part.trim()).length,
    wordsPerSentence: sentences ? Math.round(words / sentences) : 0,
    linking,
    linkingTotal: linking.reduce((sum, item) => sum + item.count, 0),
    mostRepeated: top && top[1] > 2 ? { word: top[0], count: top[1] } : null,
  }
}

/** The lowest band of the criteria, which every criterion at that band shares; null when none is below the others. */
export function weakestBand(bands: number[]): number | null {
  const lowest = Math.min(...bands)
  return bands.length > 1 && lowest < Math.max(...bands) ? lowest : null
}

/** IELTS rounding of the mean of the criteria, as the server computes it: .25 up to .5 and .75 up to the next band. */
export function roundBand(bands: number[]) {
  const mean = bands.reduce((sum, band) => sum + band, 0) / bands.length
  return Math.floor(mean * 2 + 0.5) / 2
}

const DRAFT_PREFIX = 'writing-draft:'

export interface WritingDraft {
  texts: string[]
  /** Seconds already spent, so the clock continues after a reload. */
  seconds: number
  step?: number
  hints?: number
}

/**
 * The draft key of one learner, so two accounts on the same browser do not read each other's essays. A draft saved
 * before keys named the learner is moved to whoever opens it first, so it is not lost.
 */
export function draftKeyFor(userId: string | null | undefined, key: string): string {
  if (!userId) return key
  const owned = `${userId}:${key}`
  try {
    const earlier = window.localStorage.getItem(DRAFT_PREFIX + key)
    if (earlier !== null) {
      if (window.localStorage.getItem(DRAFT_PREFIX + owned) === null) window.localStorage.setItem(DRAFT_PREFIX + owned, earlier)
      window.localStorage.removeItem(DRAFT_PREFIX + key)
    }
  } catch { /* private mode: nothing to move */ }
  return owned
}

export function loadDraft(key: string): WritingDraft | null {
  try {
    const raw = window.localStorage.getItem(DRAFT_PREFIX + key)
    return raw ? (JSON.parse(raw) as WritingDraft) : null
  } catch { return null }
}

export function saveDraft(key: string, draft: WritingDraft) {
  try { window.localStorage.setItem(DRAFT_PREFIX + key, JSON.stringify(draft)) } catch { /* private mode: the draft lives in memory only */ }
}

export function clearDraft(key: string) {
  try { window.localStorage.removeItem(DRAFT_PREFIX + key) } catch { /* nothing stored */ }
}

const RESULT_PREFIX = 'writing-result:'

/** What the result page shows besides the grade: how long the learner wrote and which task it was. */
export interface WritingResultContext {
  seconds: number
  timeLimitSeconds: number | null
  title: string
  mode: 'practice' | 'exam'
  retryPath: string
  /**
   * Short writing only: the items the answer was judged on. The examiner's result names an item by its code alone, so the page
   * that sent the answer keeps the wording here for the result page to read.
   */
  checklist?: ReadonlyArray<{ code: string; criterion: string }>
}

export function storeResultContext(submissionId: string, context: WritingResultContext) {
  try { window.sessionStorage.setItem(RESULT_PREFIX + submissionId, JSON.stringify(context)) } catch { /* the page falls back to the grade alone */ }
}

export function loadResultContext(submissionId: string): WritingResultContext | null {
  try {
    const raw = window.sessionStorage.getItem(RESULT_PREFIX + submissionId)
    return raw ? (JSON.parse(raw) as WritingResultContext) : null
  } catch { return null }
}
