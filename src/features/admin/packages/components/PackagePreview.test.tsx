import { render, screen, within } from '@/test/render'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { PackagePreview as PreviewData } from '../types'
import { PackagePreview } from './PackagePreview'

const api = vi.hoisted(() => ({ previewVersion: vi.fn() }))
vi.mock('../api/packageApi', () => api)

const packageId = '44444444-4444-4444-8444-444444444444'
const versionId = '55555555-5555-4555-8555-555555555555'
const sectionId = '66666666-6666-4666-8666-666666666666'
const shortId = '77777777-7777-4777-8777-777777777777'
const choiceId = '88888888-8888-4888-8888-888888888888'

const preview: PreviewData = {
  packageVersionId: versionId, packageId, packageType: 'PRACTICE_SET', topicId: null, rules: {},
  sections: [{
    sectionId, title: 'Ôn Writing', skill: 'WRITING', instructions: null, sortOrder: 1, passage: null, audio: null,
    items: [
      { questionVersionId: shortId, sortOrder: 1, stem: 'Describe the trend in two sentences.', options: null, hint: null, maxScore: 1, knowledgePointMappings: [] },
      { questionVersionId: choiceId, sortOrder: 2, stem: 'Pick one.', options: [{ optionKey: 'A', content: 'Trees', sortOrder: 1 }], hint: null, maxScore: 1, knowledgePointMappings: [] },
    ],
  }],
  answers: [{
    sectionId, audioTranscript: null,
    items: [
      {
        questionVersionId: shortId, explanation: null, hint: null,
        answerSpec: {
          type: 'ESSAY', task: 'SHORT', format: 'PARAGRAPH', minWords: 20, maxWords: 80,
          checklist: [
            { code: 'OV_TREND', knowledgePointCode: 'W11_OVERVIEW', criterion: 'Nêu được xu hướng chính' },
            { code: 'OV_COMPARE', knowledgePointCode: 'W12_COMPARE', criterion: 'So sánh được hai mốc' },
          ],
        },
      },
      { questionVersionId: choiceId, explanation: null, hint: null, answerSpec: { type: 'CHOICE', correct: 'A' } },
    ],
  }],
}

describe('PackagePreview short writing', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    api.previewVersion.mockResolvedValue(preview)
  })

  it('shows the format, word range and checklist of a short writing question, and no band', async () => {
    render(<PackagePreview onClose={() => undefined} packageId={packageId} versionId={versionId} />)

    expect(await screen.findByText('Viết ngắn · Viết đoạn · 20–80 từ · 2 mục checklist')).toBeInTheDocument()
    const checklist = screen.getByRole('list', { name: 'Checklist chấm bài' })
    const lines = within(checklist).getAllByRole('listitem').map((item) => item.textContent)
    expect(lines).toEqual([
      'OV_TREND · W11_OVERVIEW — Nêu được xu hướng chính',
      'OV_COMPARE · W12_COMPARE — So sánh được hai mốc',
    ])
    expect(screen.queryByText(/band/i)).not.toBeInTheDocument()
  })

  it('keeps the answer of a choice question as it was', async () => {
    render(<PackagePreview onClose={() => undefined} packageId={packageId} versionId={versionId} />)

    expect(await screen.findByText('Đáp án đúng: A')).toBeInTheDocument()
    expect(screen.getAllByRole('list', { name: 'Checklist chấm bài' })).toHaveLength(1)
  })
})
