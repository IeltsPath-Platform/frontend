/** "Questions 21–24", "Question 5" at the start of a block of an exam part's instructions. */
const HEADING = /\bQuestions?\s+(\d+)(?:\s*[–-]\s*(\d+))?/g

/**
 * An exam's instructions keep the numbering of the test they were taken from ("Questions 31–34…"), while the learner's
 * questions are numbered from the start of the skill. Shifts every "Questions a–b" heading so the first one lands on
 * the number the part really begins at; instructions that already agree are returned as they are.
 */
export function renumberInstructions(instructions: string, firstNumber: number | undefined): string {
  if (!instructions || firstNumber === undefined) return instructions
  const first = new RegExp(HEADING.source).exec(instructions)
  if (!first) return instructions
  const offset = firstNumber - Number(first[1])
  if (offset === 0) return instructions
  return instructions.replace(HEADING, (match, from: string, to: string | undefined) => {
    const shifted = Number(from) + offset
    if (shifted < 1) return match
    const label = match.startsWith('Questions') || to ? 'Questions' : 'Question'
    return to ? `${label} ${shifted}–${Number(to) + offset}` : `${label} ${shifted}`
  })
}

/** "Write ONE WORD OR A NUMBER from the passage." / "Write NO MORE THAN TWO WORDS…": the limit of a gap-filling task. */
const WORD_LIMIT = /Write\s+(?:NO MORE THAN|AT MOST|ONE|TWO|THREE|A)\b[^.]*\./i

/**
 * The word limit stated for the questions starting at {@code firstNumber}. The instructions hold one block per group of
 * questions ("Questions 28–30: Complete the sentences. Write ONE WORD…"); the block that covers the number is searched
 * first, then the whole text. Null when the instructions state no limit.
 */
export function wordLimitFor(instructions: string, firstNumber: number | undefined): string | null {
  if (!instructions) return null
  const blocks = instructions.split(/(?=\bQuestions?\s+\d+)/)
  const covering = firstNumber === undefined ? undefined : blocks.find((block) => {
    const heading = new RegExp(HEADING.source).exec(block)
    if (!heading) return false
    const from = Number(heading[1])
    const to = heading[2] ? Number(heading[2]) : from
    return firstNumber >= from && firstNumber <= to
  })
  const found = (covering && WORD_LIMIT.exec(covering)) ?? WORD_LIMIT.exec(instructions)
  return found ? found[0].trim() : null
}
