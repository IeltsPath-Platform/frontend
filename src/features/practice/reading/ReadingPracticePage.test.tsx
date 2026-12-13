import { fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { clearAccessToken, setAccessToken } from '@/lib/httpClient'
import { ReadingPracticePage } from './ReadingPracticePage'

vi.mock('@/features/study-time/StudyActivityTracker', () => ({ StudyActivityTracker: () => null }))

const attemptId = '30000000-0000-4000-8000-000000000001'
const fetchMock = vi.fn<typeof fetch>()
const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } })
const item = (id: string, sortOrder: number) => ({ id, questionVersionId: `v-${id}`, sortOrder, questionSnapshot: JSON.stringify({ stem: `Question ${sortOrder}?`, options: null }) })
const structure = {
  sections: [{
    id: 's1', contentSectionId: 'c1', sortOrder: 1, partNo: 1,
    snapshot: { title: 'Street trees', skill: 'READING', instructions: null, partNo: 1, groups: [], passage: 'Trees cool streets.' },
    items: [item('i1', 1), item('i2', 2)],
  }],
}

function server(mode: 'STANDARD' | 'TIMED') {
  fetchMock.mockImplementation(async (input) => {
    const path = new URL(String(input)).pathname
    if (path.endsWith('/structure')) return json(structure)
    if (path.endsWith('/responses')) return json([])
    if (path === `/api/assessments/attempts/${attemptId}`) return json({ id: attemptId, mode, status: 'IN_PROGRESS', startedAt: new Date().toISOString(), expiresAt: mode === 'TIMED' ? new Date(Date.now() + 600_000).toISOString() : null })
    return json({})
  })
}
const show = () => render(<MemoryRouter initialEntries={[`/practice/reading/attempts/${attemptId}`]}><Routes>
  <Route path="/practice/reading/attempts/:attemptId" element={<ReadingPracticePage />} />
</Routes></MemoryRouter>)

describe('marking a Reading question to come back to', () => {
  beforeEach(() => { fetchMock.mockReset(); vi.stubGlobal('fetch', fetchMock); setAccessToken('test-access-token'); window.localStorage.clear() })
  afterEach(() => { clearAccessToken(); vi.unstubAllGlobals() })

  it('keeps the mark when the unfinished attempt is opened again', async () => {
    server('STANDARD')
    const first = show()
    fireEvent.click(await screen.findByRole('button', { name: 'Đánh dấu câu 2' }))
    first.unmount()

    show()

    expect(await screen.findByRole('button', { name: 'Đánh dấu câu 2' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Câu 2, chưa trả lời, đã đánh dấu' })).toBeInTheDocument()
  })

  it.each(['STANDARD', 'TIMED'] as const)('shows the mark on the question number and takes it off again (%s)', async (mode) => {
    server(mode)
    show()

    const mark = await screen.findByRole('button', { name: 'Đánh dấu câu 2' })
    const nav = screen.getByRole('navigation', { name: 'Điều hướng câu hỏi' })
    expect(mark).toHaveAttribute('aria-pressed', 'false')

    fireEvent.click(mark)

    expect(mark).toHaveAttribute('aria-pressed', 'true')
    expect(within(nav).getByRole('button', { name: 'Câu 2, chưa trả lời, đã đánh dấu' })).toBeInTheDocument()
    expect(within(nav).getByRole('button', { name: 'Câu 1, chưa trả lời' })).toBeInTheDocument()

    fireEvent.click(mark)

    expect(mark).toHaveAttribute('aria-pressed', 'false')
    expect(within(nav).getByRole('button', { name: 'Câu 2, chưa trả lời' })).toBeInTheDocument()
  })
})
