import { render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { EssayGrade } from '~types/learningPath'
import { ShortWritingChecklistResult } from './ShortWritingChecklistResult'

vi.mock('@/features/ai-result-report/ReportAiResult', () => ({
  ReportAiResult: ({ subjectId }: { subjectId: string }) => <button type="button">Báo cáo {subjectId}</button>,
}))

const CHECKLIST = [
  { code: 'C1', criterion: 'Dùng đúng cấu trúc There are' },
  { code: 'C2', criterion: 'Giữ nguyên nghĩa câu gốc' },
  { code: 'C3', criterion: 'Viết hoa đầu câu' },
]

function grade(over: Partial<EssayGrade> = {}): EssayGrade {
  return {
    submissionId: 'sub-1', status: 'GRADED', wordCount: 6, overallBand: null, passed: false, criteria: [], corrections: [],
    studyPoints: [], summary: null, pointsCharged: 3, sampleAnswer: null, countsForMastery: true,
    rewrite: 'There are many trees in the city.',
    checklist: [
      { code: 'C1', criterion: null, judgment: 'FAIL', excerpt: 'There is many trees', reason: 'Sai sự hòa hợp chủ vị.', fix: 'There are many trees', knowledgePointId: 'kp-1' },
      { code: 'C2', criterion: null, judgment: 'PASS', excerpt: 'in the city', reason: null, fix: null, knowledgePointId: 'kp-2' },
      { code: 'C3', criterion: null, judgment: 'NOT_ASSESSED', excerpt: null, reason: null, fix: null, knowledgePointId: 'kp-3' },
    ],
    ...over,
  }
}

const TEXT = 'There is many trees in the city.'

function renderResult(value: EssayGrade = grade()) {
  return render(<ShortWritingChecklistResult checklist={CHECKLIST} essayText={TEXT} grade={value} />)
}

describe('result of a short answer', () => {
  it('lists each checked item with its verdict: pass, fail, and not assessed as neutral', () => {
    renderResult()
    const items = within(screen.getByRole('list', { name: 'Kết quả theo từng mục kiểm tra' })).getAllByRole('listitem')

    expect(items).toHaveLength(3)
    expect(items[0]).toHaveTextContent('Dùng đúng cấu trúc There are')
    expect(items[0]).toHaveTextContent('✘')
    expect(items[0]).toHaveTextContent('Chưa đạt')
    expect(items[1]).toHaveTextContent('✔')
    expect(items[1]).toHaveTextContent('Đạt')
    expect(items[2]).toHaveTextContent('Chưa xác định')
    expect(items[2]).not.toHaveTextContent('Chưa đạt')
    expect(items[2]).toHaveClass('is-neutral')
  })

  it('gives the reason and the suggestion of an item, and quotes what was checked', () => {
    renderResult()
    const [failed] = within(screen.getByRole('list', { name: 'Kết quả theo từng mục kiểm tra' })).getAllByRole('listitem')

    expect(failed).toHaveTextContent('Sai sự hòa hợp chủ vị.')
    expect(failed).toHaveTextContent('Gợi ý: There are many trees')
    expect(failed.querySelector('q')).toHaveTextContent('There is many trees')
  })

  it('marks the quoted parts in the learner text, and nothing for an item that was not assessed', () => {
    const { container } = renderResult()
    const marks = [...container.querySelectorAll('.lp-short-result__text mark')]

    expect(marks.map((mark) => mark.textContent)).toEqual(['There is many trees', 'in the city'])
    expect(marks[0]).toHaveClass('is-fail')
    expect(marks[1]).toHaveClass('is-pass')
  })

  it('shows the rewrite and no band', () => {
    renderResult()

    expect(screen.getByRole('heading', { name: 'Bản viết lại gợi ý' })).toBeInTheDocument()
    expect(screen.getByText('There are many trees in the city.')).toBeInTheDocument()
    expect(screen.queryByText('Band tổng')).not.toBeInTheDocument()
    expect(screen.queryByText(/band/i)).not.toBeInTheDocument()
  })

  it('reports a pass when every assessed item passed', () => {
    renderResult(grade({
      passed: true,
      checklist: [
        { code: 'C1', criterion: null, judgment: 'PASS', excerpt: null, reason: null, fix: null, knowledgePointId: null },
        { code: 'C3', criterion: null, judgment: 'NOT_ASSESSED', excerpt: null, reason: null, fix: null, knowledgePointId: null },
      ],
    }))
    expect(screen.getByRole('status')).toHaveTextContent('Đạt: mọi mục đã được đánh giá đều đạt.')
  })

  it('does not call a grade with nothing assessed a fail', () => {
    renderResult(grade({
      checklist: [{ code: 'C1', criterion: null, judgment: 'NOT_ASSESSED', excerpt: null, reason: null, fix: null, knowledgePointId: null }],
    }))
    expect(screen.getByRole('status')).toHaveTextContent('Chưa đủ cơ sở để đánh giá')
    expect(screen.getByRole('status')).not.toHaveTextContent('Chưa đạt')
  })

  it('says a result that does not count for mastery is practice only', () => {
    renderResult(grade({ countsForMastery: false }))
    expect(screen.getByText('Lần chấm này chỉ để luyện và nhận nhận xét, không tính vào mastery.')).toBeInTheDocument()
  })

  it('says nothing about mastery when the grade counts', () => {
    renderResult(grade({ countsForMastery: true }))
    expect(screen.queryByText(/không tính vào mastery/)).not.toBeInTheDocument()
  })

  it('leaves out the rewrite when the grader gave none', () => {
    renderResult(grade({ rewrite: null }))
    expect(screen.queryByRole('heading', { name: 'Bản viết lại gợi ý' })).not.toBeInTheDocument()
  })
})
