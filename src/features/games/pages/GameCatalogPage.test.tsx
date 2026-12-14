import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { gameApi } from '../api/gameApi'
import type { ActiveGame } from '../types/game'
import { GameCatalogPage } from './GameCatalogPage'

vi.mock('../api/gameApi', () => ({
  gameApi: {
    catalog: vi.fn(),
    join: vi.fn(),
    activeGame: vi.fn(),
    leaveActiveGame: vi.fn(),
  },
}))

const waiting: ActiveGame = {
  roomId: 'old-room',
  roomCode: 'OLD123',
  playerMode: 'MULTIPLAYER',
  roomStatus: 'WAITING',
  matchId: null,
  playerStatus: null,
}

function setup() {
  return render(
    <MemoryRouter initialEntries={['/games']}>
      <Routes>
        <Route path="/games" element={<GameCatalogPage />} />
        <Route path="/games/rooms/:roomId" element={<h1>Sảnh nhiều người</h1>} />
      </Routes>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe = vi.fn()
      unobserve = vi.fn()
      disconnect = vi.fn()
    },
  )
  vi.resetAllMocks()
  vi.mocked(gameApi.catalog).mockResolvedValue({ games: [] })
  vi.mocked(gameApi.activeGame).mockResolvedValue(null)
  vi.mocked(gameApi.leaveActiveGame).mockResolvedValue(null)
})

afterEach(() => vi.unstubAllGlobals())

describe('Unfinished game reminder on the catalogue', () => {
  it('asks right away whether to rejoin the room the learner is still in', async () => {
    vi.mocked(gameApi.activeGame).mockResolvedValue(waiting)
    setup()
    await screen.findByRole('heading', { name: 'Bạn đang ở trong phòng chơi' })
    expect(screen.getByText(/sảnh chờ của phòng OLD123/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Tham gia lại phòng' }))
    await screen.findByRole('heading', { name: 'Sảnh nhiều người' })
    expect(gameApi.leaveActiveGame).not.toHaveBeenCalled()
  })

  it('leaves the old room without joining another one', async () => {
    vi.mocked(gameApi.activeGame).mockResolvedValue(waiting)
    setup()
    fireEvent.click(await screen.findByRole('button', { name: 'Rời phòng cũ' }))
    await waitFor(() =>
      expect(
        screen.queryByRole('heading', { name: 'Bạn đang ở trong phòng chơi' }),
      ).not.toBeInTheDocument(),
    )
    expect(gameApi.leaveActiveGame).toHaveBeenCalledTimes(1)
    expect(gameApi.join).not.toHaveBeenCalled()
  })

  it('shows nothing when there is no unfinished game', async () => {
    setup()
    await waitFor(() => expect(gameApi.activeGame).toHaveBeenCalled())
    expect(
      screen.queryByRole('heading', { name: 'Bạn đang ở trong phòng chơi' }),
    ).not.toBeInTheDocument()
  })
})
