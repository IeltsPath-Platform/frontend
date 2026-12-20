import { describe, expect, it } from 'vitest'
import { splitClass } from './setMaterial'

const empty = { title: '', paragraphs: [] }

describe('the frame around a question set', () => {
  it('is one column when there is nothing to read or listen to', () => {
    expect(splitClass({ passage: null, audio: null })).toBe('lp-split lp-split--single')
    expect(splitClass({ passage: empty, audio: { mediaUrl: null } })).toBe('lp-split lp-split--single')
  })

  it('keeps the second column for a passage or a recording', () => {
    expect(splitClass({ passage: { title: '', paragraphs: [{ label: null, text: 'Bees matter.' }] }, audio: null })).toBe('lp-split')
    expect(splitClass({ passage: empty, audio: { mediaUrl: 'https://media.test/a.mp3' } })).toBe('lp-split')
  })
})
