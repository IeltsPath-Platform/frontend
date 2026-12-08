import { describe, expect, it } from 'vitest'
import { showsPracticeTab } from './lessonPractice'

const base = { skill: 'READING', hasPracticeSets: false, requiresPractice: true as boolean | null, active: false }

describe('showsPracticeTab', () => {
  it('keeps the tab of a lesson whose Practice is required, as for every skill but Writing', () => {
    expect(showsPracticeTab(base)).toBe(true)
    expect(showsPracticeTab({ ...base, skill: 'LISTENING' })).toBe(true)
    expect(showsPracticeTab({ ...base, skill: null })).toBe(true)
  })

  it('hides it when Practice is not required and there are no sets', () => {
    expect(showsPracticeTab({ ...base, requiresPractice: false })).toBe(false)
    expect(showsPracticeTab({ ...base, requiresPractice: null })).toBe(false)
  })

  it('does not offer a Writing lesson a Practice it has no sets for, whatever the status says', () => {
    expect(showsPracticeTab({ ...base, skill: 'WRITING' })).toBe(false)
    expect(showsPracticeTab({ ...base, skill: 'writing' })).toBe(false)
  })

  it('shows a Writing lesson its Practice when it does have sets, or when the learner is already there', () => {
    expect(showsPracticeTab({ ...base, skill: 'WRITING', hasPracticeSets: true })).toBe(true)
    expect(showsPracticeTab({ ...base, skill: 'WRITING', active: true })).toBe(true)
  })
})
