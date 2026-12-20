import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { PlacementPastResultPage } from './PlacementPastResultPage'

const api = vi.hoisted(() => ({ getCurrentPlacementAttempt: vi.fn() }))
vi.mock('../api', async (importOriginal) => ({ ...(await importOriginal<typeof import('../api')>()), learningApi: api }))
vi.mock('../placement/PlacementResultView', () => ({
  PlacementResultView: ({ past }: { past?: boolean }) => <p>{past ? 'Không có khóa gợi ý' : 'Có khóa gợi ý'}</p>,
}))

function show(attemptId: string) {
  render(
    <MemoryRouter initialEntries={[`/learn/placement/results/${attemptId}`]}>
      <Routes><Route path="/learn/placement/results/:attemptId" element={<PlacementPastResultPage />} /></Routes>
    </MemoryRouter>,
  )
}

describe('a placement report opened from the history', () => {
  beforeEach(() => { api.getCurrentPlacementAttempt.mockResolvedValue({ id: 'newest', status: 'SUBMITTED' }) })

  it('keeps the suggested courses when it is the newest test', async () => {
    show('newest')
    expect(await screen.findByText('Có khóa gợi ý')).toBeInTheDocument()
  })

  it('leaves them out for an older test', async () => {
    show('older')
    await vi.waitFor(() => expect(api.getCurrentPlacementAttempt).toHaveBeenCalled())
    expect(screen.getByText('Không có khóa gợi ý')).toBeInTheDocument()
  })
})
