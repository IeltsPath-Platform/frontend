import { render, screen } from '@/test/render'
import { describe, expect, it, vi } from 'vitest'
import type { SpeakingResultView } from '@/features/practice/speaking/speakingResultView'
import { SpeakingReport } from './ReportSkillPanels'

vi.mock('@/features/practice/speaking/SpeakingSubmissionResultPage', () => ({
  SpeakingResultDetail: () => <p>Detail of the placement Speaking</p>,
}))

vi.mock('@/features/ai-result-report/ReportAiResult', () => ({
  ReportAiResult: ({ subjectType, subjectId, gradedAt }: { subjectType: string; subjectId: string; gradedAt?: string | null }) => (
    <p data-graded-at={gradedAt ?? undefined}>Reports {subjectType} {subjectId}</p>
  ),
}))

const detail = {} as SpeakingResultView

describe('SpeakingReport report control', () => {
  it('reports the Speaking of a placement test by its placement attempt once it is graded', () => {
    render(<SpeakingReport band={6} detail={detail} feedback={null} gradedAt="2026-12-01T00:00:00Z" reportAttemptId="attempt-1" />)

    expect(screen.getByText('Detail of the placement Speaking')).toBeInTheDocument()
    expect(screen.getByText('Reports PLACEMENT_SPEAKING attempt-1')).toHaveAttribute('data-graded-at', '2026-12-01T00:00:00Z')
  })

  it('offers no report when the Speaking was not graded by the AI', () => {
    render(<SpeakingReport band={5.5} feedback={null} reportAttemptId={undefined} />)

    expect(screen.queryByText(/^Reports /)).not.toBeInTheDocument()
  })

  it('offers no report on the feedback of an Assessment grade without the detail', () => {
    render(<SpeakingReport band={6} feedback={{ summary: 'Tốt.', criteria: [] }} />)

    expect(screen.queryByText(/^Reports /)).not.toBeInTheDocument()
  })
})
