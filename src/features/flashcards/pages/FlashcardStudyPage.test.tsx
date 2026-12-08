import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import { flashcardApi, type Flashcard } from '../api/flashcardApi'
import { FlashcardStudyPage } from './FlashcardStudyPage'

vi.mock('@/components/SiteNavbar', () => ({ SiteNavbar: () => null }))
vi.mock('@/components/OwlHero', () => ({ OwlHero: () => null }))
vi.mock('../components/OwlCoach', () => ({ OwlCoach: () => null }))
vi.mock('../components/StudyHero', () => ({ StudyHero: () => null }))
vi.mock('../components/FlashcardFace', () => ({ FlashcardFace: () => null }))

// A full batch, so the page offers another round when this one ends.
const CARDS = Array.from({ length: 20 }, (_, index) => ({ id: `card-${index}`, leitnerBox: 1 }) as Flashcard)

async function answerRound() {
  const user = userEvent.setup()
  await screen.findByRole('button', { name: /Lật thẻ/ })
  for (let index = 0; index < CARDS.length; index++) {
    await user.click(await screen.findByRole('button', { name: /Lật thẻ/ }))
    await user.click(screen.getByRole('button', { name: /Đã nhớ/ }))
  }
}

describe('FlashcardStudyPage', () => {
  it('sends one session id per round and a new one for the next round', async () => {
    vi.spyOn(flashcardApi, 'dueCards').mockResolvedValue({ items: CARDS, total: CARDS.length } as Awaited<ReturnType<typeof flashcardApi.dueCards>>)
    const review = vi.spyOn(flashcardApi, 'review').mockResolvedValue(CARDS[0])
    render(<MemoryRouter><FlashcardStudyPage /></MemoryRouter>)

    await answerRound()
    await userEvent.click(await screen.findByRole('button', { name: /Ôn tiếp/ }))
    await answerRound()
    await waitFor(() => expect(review).toHaveBeenCalledTimes(40))

    const requestIds = review.mock.calls.map((call) => call[2])
    const sessionIds = review.mock.calls.map((call) => call[3])
    expect(new Set(requestIds).size).toBe(40)
    expect(new Set(sessionIds.slice(0, 20)).size).toBe(1)
    expect(new Set(sessionIds.slice(20)).size).toBe(1)
    expect(sessionIds[0]).toBeTruthy()
    expect(sessionIds[20]).not.toBe(sessionIds[0])
  }, 30_000)
})
