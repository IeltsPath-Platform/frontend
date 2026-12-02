import { fireEvent, render, screen } from '@/test/render'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import { WritingReport, type ReportTask } from './ReportSkillPanels'

vi.mock('@/features/practice/writing/WritingResultPage', () => ({
  WritingResultDetail: ({ submission, reportSubject, gradedAt }: { submission: { essayText?: string }; reportSubject?: { subjectType: string; subjectId: string }; gradedAt?: string | null }) => (
    <>
      <p>Detail of {submission.essayText}</p>
      {reportSubject ? <p data-graded-at={gradedAt ?? undefined}>Reports {reportSubject.subjectType} {reportSubject.subjectId}</p> : null}
    </>
  ),
}))

const essay = (task: string, band: number) => ({ task, band, submitted: true, feedback: null })
const tasks = [
  { title: 'Task 1', essay: essay('TASK_1', 5), detail: { submissionId: 'a', status: 'GRADED', essayText: 'the chart essay' } },
  { title: 'Task 2', essay: essay('TASK_2', 6), detail: { submissionId: 'b', status: 'GRADED', essayText: 'the opinion essay' } },
] as ReportTask[]

describe('WritingReport', () => {
  it('reports a graded essay by its attempt item, and none that has no attempt item to report', () => {
    const withItem = [{ ...tasks[0], reportItemId: 'item-1', gradedAt: '2026-11-18T00:00:00Z' }, tasks[1]] as ReportTask[]
    render(<MemoryRouter><WritingReport band={5.5} tasks={withItem} /></MemoryRouter>)

    expect(screen.getByText('Reports ASSESSMENT_ESSAY item-1')).toHaveAttribute('data-graded-at', '2026-11-18T00:00:00Z')

    fireEvent.click(screen.getByRole('button', { name: 'Task 2 · 6.0' }))
    expect(screen.getByText('Detail of the opinion essay')).toBeInTheDocument()
    expect(screen.queryByText(/^Reports /)).not.toBeInTheDocument()
  })

  it('shows the practice detail of one task at a time', () => {
    render(<MemoryRouter><WritingReport band={5.5} tasks={tasks} /></MemoryRouter>)

    expect(screen.getByText('Detail of the chart essay')).toBeInTheDocument()
    expect(screen.queryByText('Detail of the opinion essay')).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Task 2 · 6.0' }))

    expect(screen.getByText('Detail of the opinion essay')).toBeInTheDocument()
    expect(screen.queryByText('Detail of the chart essay')).not.toBeInTheDocument()
  })

  it('says an essay without a band was not graded when the result is partial, and is still grading otherwise', () => {
    const ungraded = [{ title: 'Task 2', essay: { task: 'TASK_2', band: null, submitted: true, feedback: null } }] as ReportTask[]

    const { unmount } = render(<MemoryRouter><WritingReport band={null} partial tasks={ungraded} /></MemoryRouter>)

    expect(screen.getByText('Hệ thống chưa chấm được bài viết này nên bài không được tính vào band.')).toBeInTheDocument()
    unmount()
    render(<MemoryRouter><WritingReport band={null} tasks={ungraded} /></MemoryRouter>)
    expect(screen.getByText(/Bài viết đang được chấm/)).toBeInTheDocument()
  })
})
