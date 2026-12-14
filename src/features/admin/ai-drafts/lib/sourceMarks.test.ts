import { describe, expect, it } from 'vitest'
import { sourcePieces } from './sourceMarks'

const SCRIPT = 'Receptionist: Your name?\nStudent: My name is Emily Green.'
const rangeOf = (words: string) => [SCRIPT.indexOf(words), SCRIPT.indexOf(words) + words.length] as const

describe('sourcePieces', () => {
  it('keeps the whole text, names the speakers and numbers where each evidence begins', () => {
    const pieces = sourcePieces(SCRIPT, [rangeOf('My name is Emily Green'), null], true)
    expect(pieces.map((piece) => piece.text).join('')).toBe(SCRIPT)
    expect(pieces.filter((piece) => piece.speaker).map((piece) => piece.text)).toEqual(['Receptionist:', 'Student:'])
    expect(pieces.filter((piece) => piece.starts.length > 0)).toEqual([
      { text: 'My name is Emily Green', questions: [0], starts: [0], speaker: false },
    ])
  })

  it('gives the words two questions share to both of them', () => {
    const pieces = sourcePieces(SCRIPT, [rangeOf('My name is Emily'), rangeOf('Emily Green')], true)
    expect(pieces.filter((piece) => piece.questions.length > 0).map((piece) => [piece.text, piece.questions, piece.starts])).toEqual([
      ['My name is ', [0], [0]], ['Emily', [0, 1], [1]], [' Green', [1], []],
    ])
  })

  it('finds no speaker in a passage, nor in a sentence that has a colon', () => {
    expect(sourcePieces(SCRIPT, [], false)).toHaveLength(1)
    expect(sourcePieces('There are three rules you must always follow: be quiet.', [], true).some((piece) => piece.speaker)).toBe(false)
  })
})
