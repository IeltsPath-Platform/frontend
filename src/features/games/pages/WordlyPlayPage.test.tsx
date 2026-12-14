import { act, createEvent, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { CurrentWord } from '../types/game'
import { WordlyPlayPage } from './WordlyPlayPage'

const hook = vi.hoisted(() => ({ game: {} as Record<string, unknown> }))
vi.mock('../hooks/useWordlyMatch', () => ({ useWordlyMatch: () => hook.game }))
vi.mock('@/features/auth/authSession', () => ({
  useAuthSession: () => ({ email: 'player@example.com' }),
}))

const submit = vi.fn()

function word(change: Partial<CurrentWord> = {}): CurrentWord {
  return {
    playerWordId: 'word-1',
    wordNumber: 1,
    wordLimit: 10,
    meaning: 'không khí',
    columns: 3,
    maxAttempts: 4,
    attemptsUsed: 0,
    timeEnabled: false,
    deadlineAt: null,
    wordStatus: 'ACTIVE',
    player: {
      status: 'ACTIVE',
      livesRemaining: 4,
      totalScore: 0,
      currentStreak: 0,
      bestStreak: 0,
    },
    guesses: [],
    keyboard: {},
    hint: null,
    ...change,
  }
}

const guessed = word({
  attemptsUsed: 1,
  guesses: [
    { attemptNumber: 1, guess: 'EAR', letters: ['ABSENT', 'PRESENT', 'CORRECT'] },
  ],
  keyboard: { E: 'ABSENT', A: 'PRESENT', R: 'CORRECT' },
})

function page() {
  return (
    <MemoryRouter initialEntries={['/games/matches/match-1/play']}>
      <Routes>
        <Route path="/games/matches/:matchId/play" element={<WordlyPlayPage />} />
      </Routes>
    </MemoryRouter>
  )
}

function open(change: Record<string, unknown> = {}) {
  hook.game = {
    word: word(),
    match: { playerMode: 'SOLO' },
    ownPlayer: { userId: 'me', status: 'ACTIVE' },
    ranking: null,
    room: null,
    loading: false,
    error: null,
    busy: false,
    pending: null,
    feedback: null,
    hint: null,
    revealing: null,
    connected: true,
    submit,
    revealHint: vi.fn(),
    leave: vi.fn(),
    refresh: vi.fn(),
    ...change,
  }
  return render(page())
}

/** The letters in one row of the board; rows count from 1. */
function row(number: number) {
  return screen.getByLabelText(`Lượt ${number}`).textContent
}

describe('WordlyPlayPage', () => {
  beforeEach(() => submit.mockReset())

  it('types, deletes and sends with the physical keyboard', async () => {
    open()
    await userEvent.keyboard('aix{Backspace}r{Enter}')
    expect(row(1)).toBe('AIR')
    expect(submit).toHaveBeenCalledExactlyOnceWith('AIR')
  })

  it('has no on-screen letter keys', () => {
    open()
    expect(screen.queryByRole('button', { name: 'A' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Xóa chữ' })).not.toBeInTheDocument()
  })

  it('leaves browser shortcuts alone', () => {
    open()
    for (const modifier of ['ctrlKey', 'metaKey', 'altKey']) {
      const event = createEvent.keyDown(document.body, { key: 'r', [modifier]: true })
      fireEvent(document.body, event)
      expect(event.defaultPrevented).toBe(false)
    }
    expect(row(1)).toBe('')
  })

  it('says how long the word is when Enter comes too early, until the next letter', async () => {
    open()
    await userEvent.keyboard('ai{Enter}')
    expect(screen.getByRole('alert')).toHaveTextContent('Từ này có 3 chữ cái.')
    expect(submit).not.toHaveBeenCalled()
    await userEvent.keyboard('r')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('does not send again while Enter is held down', async () => {
    open()
    await userEvent.keyboard('air')
    fireEvent.keyDown(document.body, { key: 'Enter', repeat: true })
    expect(submit).not.toHaveBeenCalled()
  })

  it('keeps the letter and warns when a Vietnamese input method is on', () => {
    open()
    fireEvent.keyDown(document.body, { key: 'ê' })
    expect(row(1)).toBe('E')
    expect(screen.getByRole('alert')).toHaveTextContent('Bộ gõ tiếng Việt đang bật')
  })

  it('replaces the letter when a Vietnamese input method sends Backspace and the accented one at once', () => {
    open()
    act(() => {
      for (const key of ['e', 'Backspace', 'ê']) fireEvent.keyDown(document.body, { key })
    })
    expect(row(1)).toBe('E')
    expect(screen.getByRole('alert')).toHaveTextContent('Bộ gõ tiếng Việt đang bật')
  })

  it('sends with Enter right after the hint dialog closes', async () => {
    open({ word: guessed })
    await userEvent.click(screen.getByRole('button', { name: /Gợi ý/ }))
    await userEvent.keyboard('air')
    expect(row(2)).toBe('')
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    await userEvent.keyboard('air{Enter}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(submit).toHaveBeenCalledExactlyOnceWith('AIR')
  })

  it('takes text from the field once, for phones and screen readers', async () => {
    open()
    const field = screen.getByRole('textbox', { name: 'Nhập từ gồm 3 chữ cái' })
    await userEvent.type(field, 'a-ir{Enter}')
    expect(row(1)).toBe('AIR')
    expect(submit).toHaveBeenCalledExactlyOnceWith('AIR')
  })

  it('follows a composing phone keyboard and starts the next row empty', () => {
    const view = open()
    const field = screen.getByRole<HTMLInputElement>('textbox')
    fireEvent.compositionStart(field)
    fireEvent.input(field, { target: { value: 'ai' }, isComposing: true })
    expect(field.value).toBe('ai')
    expect(row(1)).toBe('AI')
    hook.game = { ...hook.game, word: guessed }
    act(() => view.rerender(page()))
    expect(field.value).toBe('')
    expect(row(2)).toBe('')
  })

  it('takes no letters while a guess is being sent, and keeps the field enabled', async () => {
    open({ busy: true })
    const field = screen.getByRole('textbox')
    await userEvent.keyboard('air')
    await userEvent.type(field, 'air{Enter}')
    expect(row(1)).toBe('')
    expect(submit).not.toHaveBeenCalled()
    expect(field).toBeEnabled()
  })

  it('shows the tried letters and reads the last guess out', () => {
    open({ word: guessed })
    const letters = screen.getByRole('list', { name: 'Chữ đã thử' })
    expect([...letters.children].map((item) => item.className)).toEqual([
      'CORRECT',
      'PRESENT',
      'ABSENT',
    ])
    expect(
      screen.getByText(
        'Lượt 1: E không có trong từ, A có trong từ, sai vị trí, R đúng vị trí.',
      ),
    ).toHaveAttribute('aria-live', 'polite')
  })

  it('still plays a longer word of a match started before the limit', async () => {
    open({ word: word({ columns: 11, maxAttempts: 12 }) })
    await userEvent.keyboard('environment{Enter}')
    expect(submit).toHaveBeenCalledExactlyOnceWith('ENVIRONMENT')
  })

  it('gives spectators nothing to type in', () => {
    open({
      word: null,
      match: { playerMode: 'MULTIPLAYER' },
      ownPlayer: { userId: 'me', status: 'FINISHED', totalScore: 100 },
    })
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
  })
})
