import type { LetterStatus } from '../types/game'

export const letterStatusLabel: Record<LetterStatus, string> = {
  CORRECT: 'đúng vị trí',
  PRESENT: 'có trong từ, sai vị trí',
  ABSENT: 'không có trong từ',
}
