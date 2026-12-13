import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { WordDetailPage } from './WordDetailPage'
import { notebookApi } from '../api/notebookApi'

vi.mock('../api/notebookApi', () => ({
  notebookApi: {
    getVocabularyItem: vi.fn(),
    getSavedNotebookSenses: vi.fn(),
    getNotebookEntries: vi.fn(),
    saveNotebookEntry: vi.fn(),
    setNotebookEntryLevel: vi.fn(),
    saveSenseNote: vi.fn(),
  },
}))

vi.mock('@/features/auth/authSession', () => ({
  useAuthSession: () => ({ isLoggedIn: true, userName: 'Learner' }),
}))

const MOCK_DETAIL = {
  id: 'word-123',
  lemma: 'resilience',
  ipaUk: '/rɪˈzɪl.jəns/',
  ipaUs: '/rɪˈzɪl.jəns/',
  audioUkReference: 'https://media.example/uk/resilience.mp3',
  audioUsReference: 'https://media.example/us/resilience.mp3',
  cefrLevel: 'C1',
  frequencyRank: 2450,
  academicWordList: true,
  topic: 'Psychology',
  senses: [
    {
      id: 'sense-100',
      vietnameseMeaning: 'khả năng phục hồi, kiên cường',
      englishDefinition: 'the capacity to recover quickly from difficulties',
      exampleSentence: 'Courage and resilience are essential.',
      partOfSpeech: 'noun',
    },
  ],
  collocations: [
    { id: 'c1', phrase: 'build resilience', meaning: 'xây dựng sự kiên cường', example: 'Practice helps build resilience.' },
  ],
  thesaurus: [
    { id: 't1', word: 'toughness', relation: 'SYNONYM' as const },
    { id: 't2', word: 'fragility', relation: 'ANTONYM' as const },
  ],
  commonMistakes: [
    { id: 'm1', mistake: 'resiliance', correction: 'resilience', explanation: 'Chính tả với chữ e, không phải a.' },
  ],
  examples: [
    { id: 'e1', sentence: 'The team showed remarkable resilience.', translation: 'Đội bóng đã thể hiện sự kiên cường đáng nể.' },
  ],
  counts: {
    definitions: 1,
    collocations: 1,
    thesaurus: 2,
    commonMistakes: 1,
    examples: 1,
  },
}

describe('WordDetailPage', () => {
  beforeEach(() => {
    vi.stubGlobal('ResizeObserver', class {
      observe() {}
      unobserve() {}
      disconnect() {}
    })
    vi.clearAllMocks()
    vi.mocked(notebookApi.getVocabularyItem).mockResolvedValue(MOCK_DETAIL)
    vi.mocked(notebookApi.getSavedNotebookSenses).mockResolvedValue(['sense-100'])
    vi.mocked(notebookApi.getNotebookEntries).mockResolvedValue({
      items: [
        {
          flashcardId: 'fc-1',
          vocabularySenseId: 'sense-100',
          vocabularyItemId: 'word-123',
          lemma: 'resilience',
          ipa: '/rɪˈzɪl.jəns/',
          pronunciationAudioReference: null,
          partOfSpeech: 'noun',
          vietnameseMeaning: 'khả năng phục hồi',
          englishDefinition: null,
          exampleSentence: null,
          imageUrl: null,
          level: 'FAMILIAR',
          leitnerBox: 2,
          reviewCount: 3,
          lastReviewedAt: null,
          nextReviewAt: null,
          createdAt: '2026-10-25T00:00:00Z',
          note: 'Từ rất hay gặp trong bài đọc IELTS.',
        },
      ],
      page: 0,
      size: 10,
      total: 1,
    })
  })

  it('renders word header, tabs, quick info, and saved understanding level', async () => {
    render(
      <MemoryRouter initialEntries={['/vocabulary/word-123']}>
        <Routes>
          <Route path="/vocabulary/:id" element={<WordDetailPage />} />
        </Routes>
      </MemoryRouter>
    )

    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1, name: 'resilience' })).toBeInTheDocument()
    })

    expect(screen.getAllByText('C1').length).toBeGreaterThan(0)
    expect(screen.getByText('#2450')).toBeInTheDocument()
    expect(screen.getByText('Psychology')).toBeInTheDocument()

    // Tab buttons with counts
    expect(screen.getByRole('button', { name: /Collocations/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Từ đồng \/ Trái nghĩa/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Lỗi thường gặp/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Ví dụ/i })).toBeInTheDocument()

    // Switch tab to collocations
    await userEvent.click(screen.getByRole('button', { name: /Collocations/i }))
    expect(screen.getByText('build resilience')).toBeInTheDocument()
  })

  it('does not play US audio on UK button when only US audio is available', async () => {
    const playMock = vi.fn().mockResolvedValue(undefined)
    const pauseMock = vi.fn()
    const audioInstances: Array<{ src: string; play: typeof playMock; pause: typeof pauseMock }> = []
    vi.stubGlobal('Audio', class MockAudio {
      src: string
      play = playMock
      pause = pauseMock
      constructor(src: string) {
        this.src = src
        audioInstances.push(this)
      }
    })

    vi.mocked(notebookApi.getVocabularyItem).mockResolvedValue({
      ...MOCK_DETAIL,
      ipaUk: '/rɪˈzɪl.jəns/',
      audioUkReference: null,
      ipaUs: '/rɪˈzɪl.jəns/',
      audioUsReference: 'https://media.example/us/resilience.mp3',
      pronunciationAudioReference: 'https://media.example/us/resilience.mp3',
    })

    render(
      <MemoryRouter initialEntries={['/vocabulary/word-123']}>
        <Routes>
          <Route path="/vocabulary/:id" element={<WordDetailPage />} />
        </Routes>
      </MemoryRouter>
    )

    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1, name: 'resilience' })).toBeInTheDocument()
    })

    // UK button is disabled and has title "Chưa có audio"
    const ukButton = screen.getByRole('button', { name: /Nghe phát âm Anh-Anh \(chưa có audio\)/i })
    expect(ukButton).toBeDisabled()
    expect(ukButton).toHaveAttribute('title', 'Chưa có audio')

    // Clicking UK button does not play anything and does not construct Audio with US URL
    await userEvent.click(ukButton)
    expect(playMock).not.toHaveBeenCalled()
    expect(audioInstances.some((a) => a.src.includes('us/resilience.mp3'))).toBe(false)

    // US button is available and plays US audio
    const usButton = screen.getByRole('button', { name: 'Nghe phát âm Anh-Mỹ' })
    expect(usButton).not.toBeDisabled()
    await userEvent.click(usButton)
    expect(playMock).toHaveBeenCalled()
    expect(audioInstances[0]?.src).toBe('https://media.example/us/resilience.mp3')
  })

  it('reads collocations, synonyms/antonyms, mistakes, examples, CEFR and topic from senses[]', async () => {
    vi.mocked(notebookApi.getVocabularyItem).mockResolvedValue({
      id: 'word-climate',
      lemma: 'climate',
      academicWordList: true,
      senses: [
        {
          id: 'sense-climate-1',
          partOfSpeech: 'NOUN',
          vietnameseMeaning: 'khí hậu',
          englishDefinition: 'the general weather conditions usually found in a particular place',
          exampleSentence: 'The climate is changing rapidly.',
          cefrLevel: 'B1',
          topic: { id: 'topic-env', name: 'Environment', nameVi: 'Môi trường' },
          collocations: [
            { id: 'c1', phrase: 'climate change', meaningVi: 'biến đổi khí hậu', example: 'Climate change threatens coastal cities.' },
          ],
          synonyms: [{ id: 's1', relatedLemma: 'weather', kind: 'SYNONYM' }],
          antonyms: [],
          commonMistakes: [
            { id: 'm1', wrongUsage: 'a climate is hot today', correctUsage: 'the weather is hot today', explanation: 'Climate là khí hậu dài hạn.' },
          ],
          examples: [
            { id: 'e1', sentence: 'Tropical climates have high humidity.', translationVi: 'Khí hậu nhiệt đới có độ ẩm cao.' },
          ],
        },
      ],
    })

    render(
      <MemoryRouter initialEntries={['/vocabulary/word-climate']}>
        <Routes>
          <Route path="/vocabulary/:id" element={<WordDetailPage />} />
        </Routes>
      </MemoryRouter>
    )

    expect(await screen.findByRole('heading', { level: 1, name: 'climate' })).toBeInTheDocument()
    expect(screen.getAllByText('B1').length).toBeGreaterThan(0)
    expect(screen.getByText('Môi trường')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: /Collocations/i }))
    expect(screen.getByText('climate change')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: /Từ đồng \/ Trái nghĩa/i }))
    expect(screen.getByText('weather')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: /Lỗi thường gặp/i }))
    expect(screen.getByText(/a climate is hot today/i)).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: /Ví dụ/i }))
    expect(screen.getByText(/Tropical climates have high humidity/i)).toBeInTheDocument()
  })
})

