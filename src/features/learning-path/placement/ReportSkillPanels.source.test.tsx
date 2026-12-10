import { render, screen, within } from '@/test/render'
import { describe, expect, it, vi } from 'vitest'
import { AiReferenceNote } from '@/components/AiReferenceNote'
import type { PlacementReportEssay } from '~types/learningPath'
import { SpeakingReport, WritingReport, type ReportTask } from './ReportSkillPanels'

vi.mock('@/features/practice/writing/WritingResultPage', () => ({
  WritingResultDetail: () => <><p>Detailed result</p><AiReferenceNote /></>,
}))

const note = 'Kết quả do AI chấm, chỉ mang tính tham khảo.'
const feedback = { summary: 'Nhận xét bài làm.', criteria: [], focus: [] }
const essay = (gradedBy: 'AI' | 'EXAMINER' | null | undefined): PlacementReportEssay => ({
  task: 'TASK_1', band: 6, submitted: true, feedback, gradedBy,
})

describe('Result source notes', () => {
  it.each(['AI', undefined] as const)('shows one note for a scored writing task with source %s', (source) => {
    render(<WritingReport band={6} tasks={[{ title: 'Task 1', essay: essay(source) }]} />)
    expect(screen.getAllByText(note)).toHaveLength(1)
  })

  it('shows the note only on the automatically graded task of a mixed report', () => {
    render(<WritingReport band={6} tasks={[
      { title: 'Task 1', essay: essay('AI') },
      { title: 'Task 2', essay: essay('EXAMINER') },
    ]} />)
    expect(screen.getAllByText(note)).toHaveLength(1)
    expect(within(screen.getByText('Task 2').closest('section')!).queryByText(note)).not.toBeInTheDocument()
  })

  it('keeps the single note supplied by the detailed writing result', () => {
    render(<WritingReport band={6} tasks={[{ title: 'Task 1', essay: essay('AI'), detail: {} } as ReportTask]} />)
    expect(screen.getAllByText(note)).toHaveLength(1)
  })

  it('does not render automatic detail or its note over an examiner essay', () => {
    render(<WritingReport band={6} tasks={[{ title: 'Task 1', essay: essay('EXAMINER'), detail: {} } as ReportTask]} />)
    expect(screen.queryByText(note)).not.toBeInTheDocument()
    expect(screen.queryByText('Detailed result')).not.toBeInTheDocument()
  })

  it.each(['AI', undefined] as const)('shows one note under speaking feedback with source %s', (gradedBy) => {
    render(<SpeakingReport band={6} feedback={{ ...feedback, gradedBy }} />)
    expect(screen.getAllByText(note)).toHaveLength(1)
  })

  it('keeps examiner speaking feedback free of the note', () => {
    render(<SpeakingReport band={6} feedback={{ ...feedback, gradedBy: 'EXAMINER' }} />)
    expect(screen.queryByText(note)).not.toBeInTheDocument()
  })

  it('does not attach a note to a blank or unscored essay', () => {
    render(<WritingReport band={null} tasks={[
      { title: 'Task 1', essay: { ...essay(null), band: null } },
      { title: 'Task 2', essay: { ...essay(null), submitted: false, band: 0 } },
    ]} />)
    expect(screen.queryByText(note)).not.toBeInTheDocument()
  })
})
