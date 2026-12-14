/** Typed text as A–Z letters. Accented letters lose their marks, anything that is not a letter is dropped. */
export function plainLetters(text: string) {
  const bare = text
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
  return {
    letters: bare.replace(/[^A-Za-z]/g, '').toUpperCase(),
    /** A Vietnamese input method is on, so some of the keys pressed never reach the page. */
    accented: bare !== text.normalize('NFC'),
  }
}

/** The draft after a key press, or null when the key is not one the game uses. */
export function typeKey(draft: string, key: string, columns: number) {
  if (key === 'Backspace') return { draft: draft.slice(0, -1), accented: false }
  if ([...key].length !== 1) return null
  const { letters, accented } = plainLetters(key)
  return letters
    ? { draft: (draft + letters).slice(0, columns), accented }
    : null
}
