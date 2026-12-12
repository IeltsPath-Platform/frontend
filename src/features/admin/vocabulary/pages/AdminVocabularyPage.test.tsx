import { fireEvent, render, screen, waitFor, within } from '@/test/render'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { cursorPage } from '@/test/cursor-fixtures'
import { AdminVocabularyPage } from './AdminVocabularyPage'

const { api, media } = vi.hoisted(() => ({
  api: {
    getCatalogVocabulary: vi.fn(),
    getVocabularyItem: vi.fn(),
    createAdminVocabularyItem: vi.fn(),
    addAdminVocabularySense: vi.fn(),
    updateAdminItem: vi.fn(),
    updateAdminSense: vi.fn(),
    getAdminTopics: vi.fn(),
    createAdminTopic: vi.fn(),
    updateAdminTopic: vi.fn(),
    deleteAdminTopic: vi.fn(),
    createAdminSet: vi.fn(),
    updateAdminSet: vi.fn(),
    deleteAdminSet: vi.fn(),
    getSetWords: vi.fn(),
    updateAdminSetItems: vi.fn(),
  },
  media: { uploadAdminImage: vi.fn() },
}))

const { search } = vi.hoisted(() => ({
  search: { items: vi.fn(), topics: vi.fn(), sets: vi.fn(), item: vi.fn(), topicsByIds: vi.fn(), words: vi.fn(), reorderVisible: vi.fn() },
}))

vi.mock('@/features/vocabulary/api/notebookApi', () => ({ notebookApi: api }))
vi.mock('../adminVocabularyApi', () => ({ adminVocabularyApi: search }))
vi.mock('@/features/admin/media/api/mediaUploadApi', () => media)

function show() {
  return render(<MemoryRouter><AdminVocabularyPage /></MemoryRouter>)
}

describe('AdminVocabularyPage catalog covers', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    search.items.mockResolvedValue(cursorPage([]))
    search.topics.mockResolvedValue(cursorPage([]))
    search.sets.mockResolvedValue(cursorPage([]))
    search.topicsByIds.mockResolvedValue([])
    api.createAdminTopic.mockResolvedValue({})
    api.createAdminSet.mockResolvedValue({})
    media.uploadAdminImage.mockResolvedValue({
      mediaReference: 'catalog-cover/author-1/cover.png',
      mediaUrl: 'https://storage.example/catalog-cover/author-1/cover.png',
      contentType: 'image/png',
      sizeBytes: 8,
    })
  })

  it('uploads and saves the topic cover reference', async () => {
    show()
    fireEvent.click(screen.getByRole('button', { name: /Topics/ }))
    fireEvent.click(await screen.findByRole('button', { name: 'Tạo chủ đề mới' }))

    const form = screen.getByPlaceholderText('VD: environment').closest('form')!
    fireEvent.change(within(form).getByPlaceholderText('VD: Môi trường'), { target: { value: 'Môi trường' } })
    fireEvent.change(within(form).getByPlaceholderText('VD: Environment'), { target: { value: 'Environment' } })
    fireEvent.change(within(form).getByPlaceholderText('VD: environment'), { target: { value: 'environment' } })
    const file = new File(['png-data'], 'cover.png', { type: 'image/png' })
    fireEvent.change(within(form).getByLabelText('Ảnh bìa chủ đề'), { target: { files: [file] } })

    await waitFor(() => expect(media.uploadAdminImage).toHaveBeenCalledWith(
      '/api/content/admin/vocabulary/covers', file,
    ))
    fireEvent.click(within(form).getByRole('button', { name: 'Lưu' }))

    await waitFor(() => expect(api.createAdminTopic).toHaveBeenCalledWith(expect.objectContaining({
      coverKey: 'catalog-cover/author-1/cover.png',
    })))
  })

  it('sends null when a set cover is cleared', async () => {
    show()
    fireEvent.click(screen.getByRole('button', { name: /Sets/ }))
    fireEvent.click(await screen.findByRole('button', { name: 'Tạo bộ từ mới' }))

    const form = screen.getByPlaceholderText('VD: Từ vựng Band 6.5 - 7.5').closest('form')!
    fireEvent.change(within(form).getByPlaceholderText('VD: Từ vựng Band 6.5 - 7.5'), { target: { value: 'B2 words' } })
    const file = new File(['png-data'], 'cover.png', { type: 'image/png' })
    fireEvent.change(within(form).getByLabelText('Ảnh bìa bộ từ'), { target: { files: [file] } })
    await waitFor(() => expect(media.uploadAdminImage).toHaveBeenCalledWith(
      '/api/content/admin/vocabulary/covers', file,
    ))

    fireEvent.click(within(form).getByRole('button', { name: 'Xóa ảnh bìa' }))
    fireEvent.click(within(form).getByRole('button', { name: 'Lưu' }))

    await waitFor(() => expect(api.createAdminSet).toHaveBeenCalledWith(expect.objectContaining({ coverKey: null })))
  })
})

describe('AdminVocabularyPage item form', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    search.items.mockResolvedValue(cursorPage([]))
    search.topics.mockResolvedValue(cursorPage([]))
    search.sets.mockResolvedValue(cursorPage([]))
    search.topicsByIds.mockResolvedValue([])
    api.updateAdminItem.mockResolvedValue({})
  })

  it('preserves exact UK and US values when saving a word with both pronunciations', async () => {
    search.items.mockResolvedValue(cursorPage([{ id: 'word-1', lemma: 'resilience', senses: [] }]))
    search.item.mockResolvedValue({
      id: 'word-1',
      lemma: 'resilience',
      ipaUk: '/rɪˈzɪl.jəns/',
      ipaUs: '/rɪˈzɪl.jəns/',
      audioUkReference: 'https://media/uk/resilience.mp3',
      audioUsReference: 'https://media/us/resilience.mp3',
      pronunciationAudioReference: 'https://media/us/resilience.mp3',
      frequencyRank: 1200,
      academicWordList: true,
      wordFamily: 'resilient',
      senses: [],
    })

    show()

    const wordCard = await screen.findByText('resilience')
    fireEvent.click(wordCard)

    const form = (await screen.findByRole('button', { name: /Lưu thông tin từ/i })).closest('form')!
    const ukIpaInput = within(form).getByLabelText(/Phiên âm UK/i) as HTMLInputElement
    const usIpaInput = within(form).getByLabelText(/Phiên âm US/i) as HTMLInputElement
    const ukAudioInput = within(form).getByLabelText(/Audio UK URL/i) as HTMLInputElement
    const usAudioInput = within(form).getByLabelText(/Audio US URL/i) as HTMLInputElement

    expect(ukIpaInput.value).toBe('/rɪˈzɪl.jəns/')
    expect(usIpaInput.value).toBe('/rɪˈzɪl.jəns/')
    expect(ukAudioInput.value).toBe('https://media/uk/resilience.mp3')
    expect(usAudioInput.value).toBe('https://media/us/resilience.mp3')

    fireEvent.click(screen.getByRole('button', { name: /Lưu thông tin từ/i }))

    await waitFor(() =>
      expect(api.updateAdminItem).toHaveBeenCalledWith(
        'word-1',
        expect.objectContaining({
          ipaUk: '/rɪˈzɪl.jəns/',
          ipaUs: '/rɪˈzɪl.jəns/',
          audioUkReference: 'https://media/uk/resilience.mp3',
          audioUsReference: 'https://media/us/resilience.mp3',
        }),
      ),
    )
  })

  it('keeps UK fields empty and preserves US fields when word only has US pronunciation', async () => {
    search.items.mockResolvedValue(cursorPage([{ id: 'word-2', lemma: 'apartment', senses: [] }]))
    search.item.mockResolvedValue({
      id: 'word-2',
      lemma: 'apartment',
      ipaUk: null,
      ipaUs: '/əˈpɑːrt.mənt/',
      audioUkReference: null,
      audioUsReference: 'https://media/us/apartment.mp3',
      pronunciationAudioReference: 'https://media/us/apartment.mp3',
      frequencyRank: null,
      academicWordList: false,
      wordFamily: null,
      senses: [],
    })

    show()

    const wordCard = await screen.findByText('apartment')
    fireEvent.click(wordCard)

    const form = (await screen.findByRole('button', { name: /Lưu thông tin từ/i })).closest('form')!
    const ukIpaInput = within(form).getByLabelText(/Phiên âm UK/i) as HTMLInputElement
    const usIpaInput = within(form).getByLabelText(/Phiên âm US/i) as HTMLInputElement
    const ukAudioInput = within(form).getByLabelText(/Audio UK URL/i) as HTMLInputElement
    const usAudioInput = within(form).getByLabelText(/Audio US URL/i) as HTMLInputElement

    // UK fields are empty; US fields are populated with US values
    expect(ukIpaInput.value).toBe('')
    expect(ukAudioInput.value).toBe('')
    expect(usIpaInput.value).toBe('/əˈpɑːrt.mənt/')
    expect(usAudioInput.value).toBe('https://media/us/apartment.mp3')

    fireEvent.click(screen.getByRole('button', { name: /Lưu thông tin từ/i }))

    await waitFor(() =>
      expect(api.updateAdminItem).toHaveBeenCalledWith(
        'word-2',
        expect.objectContaining({
          ipaUk: '',
          audioUkReference: '',
          ipaUs: '/əˈpɑːrt.mənt/',
          audioUsReference: 'https://media/us/apartment.mp3',
        }),
      ),
    )
  })

  it('creates a new vocabulary word with first sense, CEFR and topic, and adds a second sense', async () => {
    api.getAdminTopics.mockResolvedValue([
      { id: 'topic-1', slug: 'environment', name: 'Environment', nameVi: 'Môi trường', coverKey: null, coverUrl: null, sortOrder: 0, wordCount: 5 },
    ])
    api.createAdminVocabularyItem.mockResolvedValue({ id: 'word-new', lemma: 'sustainable', senses: [] })
    api.addAdminVocabularySense.mockResolvedValue({ id: 'word-new', lemma: 'sustainable', senses: [{ id: 'sense-1' }] })
    api.getVocabularyItem.mockResolvedValue({
      id: 'word-new',
      lemma: 'sustainable',
      senses: [
        { id: 'sense-1', vietnameseMeaning: 'bền vững', englishDefinition: 'able to continue', exampleSentence: 'Sustainable energy.', cefrLevel: 'B2', topicId: 'topic-1' },
      ],
    })

    show()

    fireEvent.click(screen.getByRole('button', { name: /Tạo từ mới/i }))
    await screen.findByRole('option', { name: 'Môi trường' })
    fireEvent.change(screen.getByLabelText(/Từ gốc/i), { target: { value: 'sustainable' } })
    fireEvent.change(screen.getByLabelText(/Nghĩa tiếng Việt/i), { target: { value: 'bền vững' } })
    fireEvent.change(screen.getByLabelText(/Câu ví dụ/i), { target: { value: 'Sustainable energy is vital.' } })
    fireEvent.change(screen.getByLabelText(/CEFR Level/i), { target: { value: 'B2' } })
    fireEvent.change(screen.getByLabelText(/Chủ đề/i), { target: { value: 'topic-1' } })
    fireEvent.click(screen.getByRole('button', { name: 'Tạo từ' }))

    await waitFor(() => expect(api.createAdminVocabularyItem).toHaveBeenCalledWith(expect.objectContaining({ lemma: 'sustainable' })))
    await waitFor(() => expect(api.addAdminVocabularySense).toHaveBeenCalledWith(
      'word-new',
      expect.objectContaining({
        vietnameseMeaning: 'bền vững',
        exampleSentence: 'Sustainable energy is vital.',
        cefrLevel: 'B2',
        topicId: 'topic-1',
      }),
    ))

    const addSenseBtn = await screen.findByRole('button', { name: /Thêm nét nghĩa/i })
    fireEvent.click(addSenseBtn)
    fireEvent.change(screen.getByLabelText(/Nghĩa tiếng Việt/i), { target: { value: 'có thể duy trì lâu dài' } })
    fireEvent.change(screen.getByLabelText(/Câu ví dụ/i), { target: { value: 'A sustainable policy.' } })
    fireEvent.click(screen.getByRole('button', { name: 'Thêm nghĩa' }))

    await waitFor(() => expect(api.addAdminVocabularySense).toHaveBeenCalledWith(
      'word-new',
      expect.objectContaining({
        vietnameseMeaning: 'có thể duy trì lâu dài',
        exampleSentence: 'A sustainable policy.',
        sortOrder: 1,
      }),
    ))
  })

  it('adds and removes words in a vocabulary set and shows real word count', async () => {
    api.getAdminSets.mockResolvedValue([
      { id: 'set-1', title: 'B2 Core', description: null, kind: 'BAND', cefrLevel: 'B2', bandRange: null, coverKey: null, coverUrl: null, wordCount: 2, sortOrder: 0, status: 'ACTIVE' },
    ])
    api.getSetWords.mockResolvedValue({
      items: [{ id: 'w1', lemma: 'climate', senses: [{ id: 's1', vietnameseMeaning: 'khí hậu' }] }],
    })
    api.getCatalogVocabulary.mockResolvedValue({
      items: [{ id: 'w2', lemma: 'habitat', senses: [{ id: 's2', vietnameseMeaning: 'môi trường sống' }] }],
    })
    api.updateAdminSetItems.mockResolvedValue(undefined)

    show()
    fireEvent.click(screen.getByRole('button', { name: /Bộ từ vựng/i }))
    expect(await screen.findByText('2 từ')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /Sắp xếp/i }))
    await screen.findByText('climate')

    fireEvent.change(screen.getByPlaceholderText(/Tìm từ để thêm vào bộ/i), { target: { value: 'habitat' } })
    fireEvent.click(screen.getByRole('button', { name: 'Tìm từ' }))

    const addBtn = await screen.findByRole('button', { name: '+ Thêm' })
    fireEvent.click(addBtn)
    fireEvent.click(screen.getByRole('button', { name: 'Lưu danh sách từ' }))

    await waitFor(() => expect(api.updateAdminSetItems).toHaveBeenCalledWith('set-1', ['s1', 's2']))
  })
})
