import { describe, expect, it } from 'vitest'
import { renumberInstructions, wordLimitFor } from './placementInstructions'

const PASSAGE_2 = 'Questions 31–34: Do the statements agree with the information in the passage? Choose TRUE, FALSE or NOT GIVEN. '
  + 'Questions 35–37: Choose the correct letter, A, B or C. '
  + 'Questions 38–40: Complete the sentences. Write ONE WORD OR A NUMBER from the passage.'

describe('renumberInstructions', () => {
  it('moves every heading to the numbers the part really has', () => {
    expect(renumberInstructions(PASSAGE_2, 11)).toBe(
      'Questions 11–14: Do the statements agree with the information in the passage? Choose TRUE, FALSE or NOT GIVEN. '
      + 'Questions 15–17: Choose the correct letter, A, B or C. '
      + 'Questions 18–20: Complete the sentences. Write ONE WORD OR A NUMBER from the passage.')
  })

  it('leaves instructions that already agree untouched', () => {
    expect(renumberInstructions('Questions 1–10. Complete the form.', 1)).toBe('Questions 1–10. Complete the form.')
  })

  it('leaves instructions without a heading or a first number untouched', () => {
    expect(renumberInstructions('Answer the questions.', 5)).toBe('Answer the questions.')
    expect(renumberInstructions(PASSAGE_2, undefined)).toBe(PASSAGE_2)
  })

  it('keeps a single question heading singular', () => {
    expect(renumberInstructions('Question 21: Choose A, B or C.', 1)).toBe('Question 1: Choose A, B or C.')
  })
})

describe('wordLimitFor', () => {
  it('reads the limit of the block that covers the group', () => {
    expect(wordLimitFor(PASSAGE_2, 38)).toBe('Write ONE WORD OR A NUMBER from the passage.')
  })

  it('prefers the block of the group over another limit in the text', () => {
    const text = 'Questions 1–5: Complete the notes. Write NO MORE THAN TWO WORDS for each answer. '
      + 'Questions 6–10: Complete the table. Write ONE WORD ONLY for each answer.'
    expect(wordLimitFor(text, 7)).toBe('Write ONE WORD ONLY for each answer.')
    expect(wordLimitFor(text, 2)).toBe('Write NO MORE THAN TWO WORDS for each answer.')
  })

  it('falls back to the whole text, and to null when no limit is stated', () => {
    expect(wordLimitFor(PASSAGE_2, 99)).toBe('Write ONE WORD OR A NUMBER from the passage.')
    expect(wordLimitFor('Questions 1–4: Complete the sentences.', 1)).toBeNull()
    expect(wordLimitFor('', 1)).toBeNull()
  })

  it('does not take "Write your answer" for a limit', () => {
    expect(wordLimitFor('Complete the sentences. Write your answer in each gap.', 1)).toBeNull()
  })
})
