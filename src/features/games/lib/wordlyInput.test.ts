import { describe, expect, it } from 'vitest'
import { plainLetters, typeKey } from './wordlyInput'

describe('plainLetters', () => {
  it('keeps letters only, in upper case', () => {
    expect(plainLetters(' wOrld-wide 2')).toEqual({
      letters: 'WORLDWIDE',
      accented: false,
    })
  })

  it('drops Vietnamese marks and reports them', () => {
    expect(plainLetters('đườngê')).toEqual({ letters: 'DUONGE', accented: true })
    // The same letter sent as a base letter followed by its mark.
    expect(plainLetters('e\u0302')).toEqual({ letters: 'E', accented: true })
  })
})

describe('typeKey', () => {
  it('adds a letter until the row is full', () => {
    expect(typeKey('AI', 'r', 3)?.draft).toBe('AIR')
    expect(typeKey('AIR', 's', 3)?.draft).toBe('AIR')
  })

  it('removes the last letter, also from an empty row', () => {
    expect(typeKey('AIR', 'Backspace', 3)?.draft).toBe('AI')
    expect(typeKey('', 'Backspace', 3)?.draft).toBe('')
  })

  it('keeps the base of an accented letter', () => {
    expect(typeKey('S', 'ê', 3)).toEqual({ draft: 'SE', accented: true })
  })

  it('ignores keys that are not letters', () => {
    for (const key of [' ', '-', '1', 'Enter', 'Tab', 'F5', 'Process', 'Dead'])
      expect(typeKey('A', key, 3)).toBeNull()
  })
})
