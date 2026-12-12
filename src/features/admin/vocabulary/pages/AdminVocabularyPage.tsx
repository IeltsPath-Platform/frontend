import { useDebouncedAdminSearch } from '../../adminSearch'
import { useCursorList } from '../../lib/useCursorList'
import { InfiniteCount, InfiniteSentinel } from '../../components/InfiniteSentinel'
import { AdminError } from '../../components/AdminState'
import { useState } from 'react'
import { TopicSearchPicker } from '../components/TopicSearchPicker'
import { VocabularySetWords } from '../components/VocabularySetWords'
import { adminVocabularyApi, type AdminSet } from '../adminVocabularyApi'
import { useForm, useWatch, type FieldValues, type Resolver } from 'react-hook-form'
import {
  BookOpen,
  Plus,
  Edit2,
  Trash2,
  Save,
  X,
  ListOrdered,
  Layers,
  Network,
  RotateCcw,
} from 'lucide-react'
import { AdminPage } from '../../pages/AdminPage'
import { useToast } from '@/components/toast/toastContext'
import { uploadAdminImage } from '@/features/admin/media/api/mediaUploadApi'
import {
  notebookApi,
  type VocabularyTopic,
  type VocabularyItemDetail,
  type AdminItemPayload,
  type AdminSensePayload,
  type AdminTopicPayload,
  type AdminSetPayload,
} from '@/features/vocabulary/api/notebookApi'
import { formatBandRange } from '@/features/vocabulary/lib/band-range'
import {
  adminItemSchema,
  adminSenseSchema,
  adminTopicSchema,
  adminSetSchema,
} from '../vocabularySchemas'
import '../../admin.css'
import { Loading } from '@/components/loading/Loading'
import type { ZodType } from 'zod'
import { createZodResolver } from '@/lib/zodResolver'

type AdminVocabTab = 'ITEMS' | 'TOPICS' | 'SETS'

interface SetMemberEntry {
  senseId: string
  itemId: string
  lemma: string
  meaning: string
}

const PART_OF_SPEECH_OPTIONS = [
  { value: 'NOUN', label: 'Danh từ (NOUN)' },
  { value: 'VERB', label: 'Động từ (VERB)' },
  { value: 'ADJECTIVE', label: 'Tính từ (ADJECTIVE)' },
  { value: 'ADVERB', label: 'Trạng từ (ADVERB)' },
  { value: 'PREPOSITION', label: 'Giới từ (PREPOSITION)' },
  { value: 'CONJUNCTION', label: 'Liên từ (CONJUNCTION)' },
  { value: 'IDIOM', label: 'Thành ngữ (IDIOM)' },
  { value: 'PHRASAL_VERB', label: 'Cụm động từ (PHRASAL_VERB)' },
] as const

/** The form's own payload type is looser than what its schema produces, so the resolver is typed by the form. */
function resolverFor<T extends FieldValues>(schema: ZodType): Resolver<T> {
  return createZodResolver(schema as ZodType<FieldValues>) as unknown as Resolver<T>
}

/** The red message of one field, shown under it after the form was sent and again as the field is edited. */
function FieldError({ error }: { error?: { message?: string } }) {
  return error?.message ? <p className="adm-field__error" role="alert">{error.message}</p> : null
}

/** The red star after the label of a required field. */
function Required() {
  return <span aria-hidden="true" className="adm-required" />
}

export function AdminVocabularyPage() {
  const { toast } = useToast()
  const [tab, setTab] = useState<AdminVocabTab>('ITEMS')

  // --------------------------------------------------------------------------
  // Tab 1: Items & Senses
  // --------------------------------------------------------------------------
  const keyword = useDebouncedAdminSearch()
  const [status, setStatus] = useState('')
  const [cefr, setCefr] = useState('')
  const [lang, setLang] = useState('all')
  const [filterTopic, setFilterTopic] = useState('')
  const catalogKey = `admin-vocabulary:${tab}:${keyword}:${status}:${cefr}:${lang}:${filterTopic}`
  const catalog = useCursorList(catalogKey, (cursor, signal) => adminVocabularyApi.items({ q: keyword, status: status || undefined, cefr: cefr || undefined, lang, topicId: filterTopic || undefined }, cursor, signal))
  const catalogItems = catalog.items
  const loadingItems = catalog.status === 'loading'
  const [selectedItemDetail, setSelectedItemDetail] = useState<VocabularyItemDetail | null>(null)
  const [loadingItemDetail, setLoadingItemDetail] = useState(false)
  const [editingSenseId, setEditingSenseId] = useState<string | null>(null)

  // Create word modal
  const [isCreateWordModalOpen, setIsCreateWordModalOpen] = useState(false)
  const [creatingWord, setCreatingWord] = useState(false)
  const [newWordForm, setNewWordForm] = useState({
    lemma: '',
    ipaUk: '',
    ipaUs: '',
    partOfSpeech: 'NOUN',
    vietnameseMeaning: '',
    englishDefinition: '',
    exampleSentence: '',
    cefrLevel: 'B1',
    topicId: '',
  })

  // Add sense modal
  const [isAddSenseModalOpen, setIsAddSenseModalOpen] = useState(false)
  const [addingSense, setAddingSense] = useState(false)
  const [newSenseForm, setNewSenseForm] = useState({
    partOfSpeech: 'NOUN',
    vietnameseMeaning: '',
    englishDefinition: '',
    exampleSentence: '',
    cefrLevel: 'B1',
    topicId: '',
  })

  // Item form
  const itemForm = useForm<AdminItemPayload>({
    resolver: resolverFor<AdminItemPayload>(adminItemSchema),
    defaultValues: {
      ipaUk: '',
      ipaUs: '',
      audioUkReference: '',
      audioUsReference: '',
      frequencyRank: null,
      academicWordList: false,
      wordFamily: '',
    },
  })

  // Sense form
  const senseForm = useForm<AdminSensePayload>({
    resolver: resolverFor<AdminSensePayload>(adminSenseSchema),
    defaultValues: {
      cefrLevel: 'B1',
      topicId: '',
      register: '',
      grammarNote: '',
      usageNote: '',
      exampleTranslation: '',
    },
  })
  const senseTopicId = useWatch({ control: senseForm.control, name: 'topicId' })

  const handleSelectItem = (id: string) => {
    setLoadingItemDetail(true)
    adminVocabularyApi
      .item(id)
      .then((detail) => {
        setSelectedItemDetail(detail)
        itemForm.reset({
          ipaUk: detail.ipaUk || '',
          ipaUs: detail.ipaUs || '',
          audioUkReference: detail.audioUkReference || '',
          audioUsReference: detail.audioUsReference || '',
          frequencyRank: detail.frequencyRank ?? null,
          academicWordList: detail.academicWordList ?? false,
          wordFamily: detail.wordFamily || '',
        })
        if (detail.senses.length > 0) {
          const firstSense = detail.senses[0]
          setEditingSenseId(firstSense.id)
          senseForm.reset({
            cefrLevel: firstSense.cefrLevel || 'B1',
            topicId: firstSense.topicId || '',
            register: firstSense.register || '',
            grammarNote: firstSense.grammarNote || '',
            usageNote: firstSense.usageNote || '',
            exampleTranslation: firstSense.exampleTranslation || '',
          })
        } else {
          setEditingSenseId(null)
        }
      })
      .catch(() => {
        toast({ title: 'Lỗi', description: 'Không thể tải chi tiết từ vựng.', tone: 'error' })
      })
      .finally(() => {
        setLoadingItemDetail(false)
      })
  }

  const handleSaveItem = async (values: AdminItemPayload) => {
    if (!selectedItemDetail) return
    try {
      await notebookApi.updateAdminItem(selectedItemDetail.id, values)
      toast({ title: 'Thành công', description: 'Đã cập nhật thông tin từ vựng.', tone: 'success' })
      handleSelectItem(selectedItemDetail.id)
    } catch {
      toast({ title: 'Lỗi', description: 'Không thể lưu từ vựng.', tone: 'error' })
    }
  }

  const handleSaveSense = async (values: AdminSensePayload) => {
    if (!editingSenseId) return
    try {
      await notebookApi.updateAdminSense(editingSenseId, values)
      toast({ title: 'Thành công', description: 'Đã cập nhật thông tin nghĩa của từ.', tone: 'success' })
      if (selectedItemDetail) handleSelectItem(selectedItemDetail.id)
    } catch {
      toast({ title: 'Lỗi', description: 'Không thể lưu nghĩa từ vựng.', tone: 'error' })
    }
  }

  const handleOpenCreateWord = () => {
    setNewWordForm({
      lemma: '',
      ipaUk: '',
      ipaUs: '',
      partOfSpeech: 'NOUN',
      vietnameseMeaning: '',
      englishDefinition: '',
      exampleSentence: '',
      cefrLevel: 'B1',
      topicId: '',
    })
    setIsCreateWordModalOpen(true)
  }

  const handleCreateWord = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!newWordForm.lemma.trim() || !newWordForm.vietnameseMeaning.trim() || !newWordForm.exampleSentence.trim()) {
      toast({ title: 'Thiếu thông tin', description: 'Vui lòng nhập từ gốc, nghĩa tiếng Việt và câu ví dụ.', tone: 'error' })
      return
    }
    setCreatingWord(true)
    try {
      const created = await notebookApi.createAdminVocabularyItem({
        lemma: newWordForm.lemma.trim(),
        ipa: newWordForm.ipaUs.trim() || newWordForm.ipaUk.trim() || null,
        ipaUk: newWordForm.ipaUk.trim() || null,
        ipaUs: newWordForm.ipaUs.trim() || null,
      })
      await notebookApi.addAdminVocabularySense(created.id, {
        partOfSpeech: newWordForm.partOfSpeech,
        vietnameseMeaning: newWordForm.vietnameseMeaning.trim(),
        englishDefinition: newWordForm.englishDefinition.trim() || null,
        exampleSentence: newWordForm.exampleSentence.trim(),
        sortOrder: 0,
        cefrLevel: newWordForm.cefrLevel || null,
        topicId: newWordForm.topicId || null,
      })
      toast({ title: 'Thành công', description: `Đã tạo từ "${created.lemma}".`, tone: 'success' })
      setIsCreateWordModalOpen(false)
      handleSearchItems(itemSearchQuery)
      handleSelectItem(created.id)
    } catch {
      toast({ title: 'Lỗi', description: 'Không thể tạo từ mới. Kiểm tra từ đã tồn tại hay chưa.', tone: 'error' })
    } finally {
      setCreatingWord(false)
    }
  }

  const handleOpenAddSense = () => {
    setNewSenseForm({
      partOfSpeech: 'NOUN',
      vietnameseMeaning: '',
      englishDefinition: '',
      exampleSentence: '',
      cefrLevel: 'B1',
      topicId: '',
    })
    setIsAddSenseModalOpen(true)
  }

  const handleAddSense = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedItemDetail) return
    if (!newSenseForm.vietnameseMeaning.trim() || !newSenseForm.exampleSentence.trim()) {
      toast({ title: 'Thiếu thông tin', description: 'Vui lòng nhập nghĩa tiếng Việt và câu ví dụ.', tone: 'error' })
      return
    }
    setAddingSense(true)
    try {
      await notebookApi.addAdminVocabularySense(selectedItemDetail.id, {
        partOfSpeech: newSenseForm.partOfSpeech,
        vietnameseMeaning: newSenseForm.vietnameseMeaning.trim(),
        englishDefinition: newSenseForm.englishDefinition.trim() || null,
        exampleSentence: newSenseForm.exampleSentence.trim(),
        sortOrder: selectedItemDetail.senses.length,
        cefrLevel: newSenseForm.cefrLevel || null,
        topicId: newSenseForm.topicId || null,
      })
      toast({ title: 'Thành công', description: 'Đã thêm nét nghĩa mới.', tone: 'success' })
      setIsAddSenseModalOpen(false)
      handleSelectItem(selectedItemDetail.id)
      handleSearchItems(itemSearchQuery)
    } catch {
      toast({ title: 'Lỗi', description: 'Không thể thêm nét nghĩa.', tone: 'error' })
    } finally {
      setAddingSense(false)
    }
  }

  // --------------------------------------------------------------------------
  // Tab 2: Topics CRUD
  // --------------------------------------------------------------------------
  const topicList = useCursorList(`admin-vocabulary-topics:${tab}:${keyword}:${status}`, (cursor, signal) => adminVocabularyApi.topics({ q: keyword, status: status || undefined }, cursor, signal))
  const topics = topicList.items
  const loadingTopics = topicList.status === 'loading'
  const [isTopicModalOpen, setIsTopicModalOpen] = useState(false)
  const [editingTopicId, setEditingTopicId] = useState<string | null>(null)
  const [topicCoverPreview, setTopicCoverPreview] = useState<string | null>(null)
  const [uploadingTopicCover, setUploadingTopicCover] = useState(false)

  const topicForm = useForm<AdminTopicPayload>({
    resolver: resolverFor<AdminTopicPayload>(adminTopicSchema),
    defaultValues: {
      slug: '',
      name: '',
      nameVi: '',
      coverKey: '',
      sortOrder: 0,
      status: 'ACTIVE',
    },
  })

  const loadTopics = topicList.refresh

  const handleOpenCreateTopic = () => {
    setEditingTopicId(null)
    topicForm.reset({
      slug: '',
      name: '',
      nameVi: '',
      coverKey: null,
      sortOrder: topics.length,
      status: 'ACTIVE',
    })
    setTopicCoverPreview(null)
    setIsTopicModalOpen(true)
  }

  const handleOpenEditTopic = (t: VocabularyTopic) => {
    setEditingTopicId(t.id)
    topicForm.reset({
      slug: t.slug,
      name: t.name,
      nameVi: t.nameVi,
      coverKey: t.coverKey,
      sortOrder: t.sortOrder,
      status: 'ACTIVE',
    })
    setTopicCoverPreview(t.coverUrl)
    setIsTopicModalOpen(true)
  }

  const handleTopicCoverUpload = async (file?: File) => {
    if (!file) return
    setUploadingTopicCover(true)
    try {
      const uploaded = await uploadAdminImage('/api/content/admin/vocabulary/covers', file)
      topicForm.setValue('coverKey', uploaded.mediaReference, { shouldDirty: true })
      setTopicCoverPreview(uploaded.mediaUrl)
    } catch {
      toast({ title: 'Lỗi', description: 'Không thể tải ảnh bìa chủ đề.', tone: 'error' })
    } finally {
      setUploadingTopicCover(false)
    }
  }

  const handleSaveTopic = async (values: AdminTopicPayload) => {
    try {
      if (editingTopicId) {
        await notebookApi.updateAdminTopic(editingTopicId, values)
        toast({ title: 'Thành công', description: 'Đã cập nhật chủ đề.', tone: 'success' })
      } else {
        await notebookApi.createAdminTopic(values)
        toast({ title: 'Thành công', description: 'Đã tạo chủ đề mới.', tone: 'success' })
      }
      setIsTopicModalOpen(false)
      loadTopics()
    } catch {
      toast({ title: 'Lỗi', description: 'Không thể lưu chủ đề.', tone: 'error' })
    }
  }

  const handleDeleteTopic = async (id: string, name: string) => {
    if (!window.confirm(`Bạn có chắc chắn muốn xóa chủ đề "${name}"?`)) return
    try {
      await notebookApi.deleteAdminTopic(id)
      toast({ title: 'Đã xóa', description: `Đã xóa chủ đề "${name}".`, tone: 'success' })
      loadTopics()
    } catch {
      toast({ title: 'Lỗi', description: 'Không thể xóa chủ đề.', tone: 'error' })
    }
  }

  // --------------------------------------------------------------------------
  // Tab 3: Sets CRUD & Reordering
  // --------------------------------------------------------------------------
  const setList = useCursorList(`admin-vocabulary-sets:${tab}:${keyword}:${status}:${cefr}:${filterTopic}`, (cursor, signal) => adminVocabularyApi.sets({ q: keyword, status: status || undefined, cefr: cefr || undefined, topicId: filterTopic || undefined }, cursor, signal))
  const sets = setList.items
  const loadingSets = setList.status === 'loading'
  const [isSetModalOpen, setIsSetModalOpen] = useState(false)
  const [editingSetId, setEditingSetId] = useState<string | null>(null)
  const [setCoverPreview, setSetCoverPreview] = useState<string | null>(null)
  const [uploadingSetCover, setUploadingSetCover] = useState(false)

  // Reordering & managing set items modal
  const [reorderSetId, setReorderSetId] = useState<string | null>(null)

  const setForm = useForm<AdminSetPayload>({
    resolver: resolverFor<AdminSetPayload>(adminSetSchema),
    defaultValues: {
      title: '',
      description: '',
      kind: 'BAND',
      cefrLevel: 'B2',
      topicId: '',
      coverKey: '',
      sortOrder: 0,
      status: 'ACTIVE',
    },
  })
  const [setKind, setTopicId] = useWatch({ control: setForm.control, name: ['kind', 'topicId'] })

  const loadSets = setList.refresh

  const handleOpenCreateSet = () => {
    setEditingSetId(null)
    setForm.reset({
      title: '',
      description: '',
      kind: 'BAND',
      cefrLevel: 'B2',
      topicId: '',
      coverKey: null,
      sortOrder: sets.length,
      status: 'ACTIVE',
    })
    setSetCoverPreview(null)
    setIsSetModalOpen(true)
  }

  const handleOpenEditSet = (s: AdminSet) => {
    setEditingSetId(s.id)
    setForm.reset({
      title: s.title,
      description: s.description || '',
      kind: s.kind,
      cefrLevel: s.cefrLevel || '',
      topicId: s.topicId || '',
      coverKey: s.coverKey,
      sortOrder: s.sortOrder,
      status: s.status,
    })
    setSetCoverPreview(s.coverUrl)
    setIsSetModalOpen(true)
  }

  const handleSetCoverUpload = async (file?: File) => {
    if (!file) return
    setUploadingSetCover(true)
    try {
      const uploaded = await uploadAdminImage('/api/content/admin/vocabulary/covers', file)
      setForm.setValue('coverKey', uploaded.mediaReference, { shouldDirty: true })
      setSetCoverPreview(uploaded.mediaUrl)
    } catch {
      toast({ title: 'Lỗi', description: 'Không thể tải ảnh bìa bộ từ.', tone: 'error' })
    } finally {
      setUploadingSetCover(false)
    }
  }

  const handleSaveSet = async (values: AdminSetPayload) => {
    try {
      if (editingSetId) {
        await notebookApi.updateAdminSet(editingSetId, values)
        toast({ title: 'Thành công', description: 'Đã cập nhật bộ từ vựng.', tone: 'success' })
      } else {
        await notebookApi.createAdminSet(values)
        toast({ title: 'Thành công', description: 'Đã tạo bộ từ mới.', tone: 'success' })
      }
      setIsSetModalOpen(false)
      loadSets()
    } catch {
      toast({ title: 'Lỗi', description: 'Không thể lưu bộ từ.', tone: 'error' })
    }
  }

  const handleDeleteSet = async (id: string, title: string) => {
    if (!window.confirm(`Bạn có chắc chắn muốn xóa bộ từ "${title}"?`)) return
    try {
      await notebookApi.deleteAdminSet(id)
      toast({ title: 'Đã xóa', description: `Đã xóa bộ từ "${title}".`, tone: 'success' })
      loadSets()
    } catch {
      toast({ title: 'Lỗi', description: 'Không thể xóa bộ từ.', tone: 'error' })
    }
  }

  const handleOpenReorder = (setId: string) => setReorderSetId(setId)

  return (
    <AdminPage
      title="Quản lý từ vựng học thuật"
      subtitle="Quản trị từ điển chuẩn Cambridge, chỉnh sửa nghĩa, chủ đề, bộ từ vựng và sắp xếp thứ tự học tập."
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
        {/* Top Tab Bar */}
        <div style={{ display: 'flex', borderBottom: '1px solid #e2e8f0', gap: '1rem' }}>
          <button
            type="button"
            onClick={() => setTab('ITEMS')}
            style={{
              padding: '0.75rem 1.25rem',
              border: 'none',
              background: 'none',
              fontWeight: 800,
              fontSize: '0.95rem',
              color: tab === 'ITEMS' ? '#2563eb' : '#64748b',
              borderBottom: tab === 'ITEMS' ? '2px solid #2563eb' : '2px solid transparent',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.4rem',
            }}
          >
            <BookOpen size={18} />
            Từ & Nghĩa (Items & Senses)
          </button>

          <button
            type="button"
            onClick={() => setTab('TOPICS')}
            style={{
              padding: '0.75rem 1.25rem',
              border: 'none',
              background: 'none',
              fontWeight: 800,
              fontSize: '0.95rem',
              color: tab === 'TOPICS' ? '#2563eb' : '#64748b',
              borderBottom: tab === 'TOPICS' ? '2px solid #2563eb' : '2px solid transparent',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.4rem',
            }}
          >
            <Network size={18} />
            Chủ đề (Topics)
          </button>

          <button
            type="button"
            onClick={() => setTab('SETS')}
            style={{
              padding: '0.75rem 1.25rem',
              border: 'none',
              background: 'none',
              fontWeight: 800,
              fontSize: '0.95rem',
              color: tab === 'SETS' ? '#2563eb' : '#64748b',
              borderBottom: tab === 'SETS' ? '2px solid #2563eb' : '2px solid transparent',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.4rem',
            }}
          >
            <Layers size={18} />
            Bộ từ vựng (Sets)
          </button>
        </div>

        <div className="adm-filters">
          <select className="adm-select" aria-label="Trạng thái từ vựng" value={status} onChange={(event) => setStatus(event.target.value)}><option value="">Mọi trạng thái</option><option value="ACTIVE">Đang dùng</option><option value="INACTIVE">Ngừng dùng</option></select>
          {tab !== 'TOPICS' ? <><select className="adm-select" aria-label="Trình độ CEFR" value={cefr} onChange={(event) => setCefr(event.target.value)}><option value="">Mọi trình độ</option>{['A1', 'A2', 'B1', 'B2', 'C1', 'C2'].map((level) => <option key={level}>{level}</option>)}</select><TopicSearchPicker value={filterTopic} onChange={setFilterTopic} /></> : null}
          {tab === 'ITEMS' ? <select className="adm-select" aria-label="Ngôn ngữ tìm kiếm" value={lang} onChange={(event) => setLang(event.target.value)}><option value="all">Từ và nghĩa</option><option value="en">Từ tiếng Anh</option><option value="vi">Nghĩa tiếng Việt</option></select> : null}
        </div>
        {/* ---------------- TAB 1: ITEMS & SENSES ---------------- */}
        {tab === 'ITEMS' && (
          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(280px, 1fr) minmax(400px, 2fr)', gap: '1.5rem', alignItems: 'start' }}>
            {/* Left Column: Item Search & Selection */}
            <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '1rem', padding: '1.25rem' }}>
              <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '0.5rem' }}>
                <button type="button" className="adm-btn adm-btn--primary" onClick={handleOpenCreateWord} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
                  <Plus size={14} /> Tạo từ mới
                </button>
              </div>
              <InfiniteCount items={catalogItems.length} total={catalog.total} noun="từ" />
              {catalog.status === 'error' ? <AdminError message={catalog.error!} onRetry={catalog.reload} /> : null}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', maxHeight: '560px', overflowY: 'auto' }}>
                {loadingItems ? (
                  <p style={{ textAlign: 'center', color: '#64748b', fontSize: '0.85rem' }}>Đang tìm kiếm…</p>
                ) : catalog.status === 'error' ? null : catalogItems.length === 0 ? (
                  <p style={{ textAlign: 'center', color: '#64748b', fontSize: '0.85rem' }}>Không tìm thấy từ nào.</p>
                ) : (
                  catalogItems.map((item) => (
                    <div
                      key={item.id}
                      onClick={() => handleSelectItem(item.id)}
                      style={{
                        padding: '0.65rem 0.85rem',
                        borderRadius: '0.5rem',
                        cursor: 'pointer',
                        background: selectedItemDetail?.id === item.id ? '#eff6ff' : '#f8fafc',
                        border: selectedItemDetail?.id === item.id ? '1px solid #93c5fd' : '1px solid #e2e8f0',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                      }}
                    >
                      <div>
                        <span style={{ fontWeight: 800, color: '#0f172a', fontSize: '0.95rem' }}>
                          {item.lemma}
                        </span>
                        {item.ipa && <span style={{ marginLeft: '0.4rem', color: '#64748b', fontSize: '0.8rem' }}>{item.ipa}</span>}
                      </div>
                      <span style={{ fontSize: '0.75rem', color: '#64748b' }}>
                        {item.senses.length} nghĩa
                      </span>
                    </div>
                  ))
                )}
                <InfiniteSentinel hasMore={catalog.hasMore} itemCount={catalogItems.length} loadingMore={catalog.loadingMore} moreError={catalog.moreError} noun="từ" onReachEnd={catalog.loadMore} onRetry={catalog.retryMore} resetKey={catalogKey} />
              </div>
            </div>

            {/* Right Column: Item & Sense Editor */}
            <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '1rem', padding: '1.5rem' }}>
              {loadingItemDetail ? (
                <div style={{ textAlign: 'center', padding: '3rem' }}>
                  <RotateCcw size={24} className="animate-spin" style={{ margin: '0 auto 0.5rem', color: '#2563eb' }} />
                  <Loading label="Đang tải dữ liệu từ…" />
                </div>
              ) : selectedItemDetail ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
                  <div>
                    <h3 style={{ margin: '0 0 0.5rem', fontSize: '1.35rem', fontWeight: 900, color: '#0f172a' }}>
                      Chỉnh sửa từ: <span style={{ color: '#2563eb' }}>{selectedItemDetail.lemma}</span>
                    </h3>
                  </div>

                  {/* Item Metadata Form */}
                  <form onSubmit={itemForm.handleSubmit(handleSaveItem)} style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '0.85rem' }}>
                    <div>
                      <label htmlFor="item-ipa-uk" style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: '#475569', marginBottom: '0.25rem' }}>
                        Phiên âm UK (IPA)
                      </label>
                      <input
                        id="item-ipa-uk"
                        type="text"
                        {...itemForm.register('ipaUk')}
                        style={{ width: '100%', padding: '0.4rem 0.65rem', borderRadius: '0.4rem', border: '1px solid #cbd5e1', fontSize: '0.85rem' }}
                      />
<FieldError error={itemForm.formState.errors.ipaUk} />
                    </div>

                    <div>
                      <label htmlFor="item-ipa-us" style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: '#475569', marginBottom: '0.25rem' }}>
                        Phiên âm US (IPA)
                      </label>
                      <input
                        id="item-ipa-us"
                        type="text"
                        {...itemForm.register('ipaUs')}
                        style={{ width: '100%', padding: '0.4rem 0.65rem', borderRadius: '0.4rem', border: '1px solid #cbd5e1', fontSize: '0.85rem' }}
                      />
<FieldError error={itemForm.formState.errors.ipaUs} />
                    </div>

                    <div>
                      <label htmlFor="item-audio-uk" style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: '#475569', marginBottom: '0.25rem' }}>
                        Audio UK URL
                      </label>
                      <input
                        id="item-audio-uk"
                        type="text"
                        {...itemForm.register('audioUkReference')}
                        style={{ width: '100%', padding: '0.4rem 0.65rem', borderRadius: '0.4rem', border: '1px solid #cbd5e1', fontSize: '0.85rem' }}
                      />
<FieldError error={itemForm.formState.errors.audioUkReference} />
                    </div>

                    <div>
                      <label htmlFor="item-audio-us" style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: '#475569', marginBottom: '0.25rem' }}>
                        Audio US URL
                      </label>
                      <input
                        id="item-audio-us"
                        type="text"
                        {...itemForm.register('audioUsReference')}
                        style={{ width: '100%', padding: '0.4rem 0.65rem', borderRadius: '0.4rem', border: '1px solid #cbd5e1', fontSize: '0.85rem' }}
                      />
<FieldError error={itemForm.formState.errors.audioUsReference} />
                    </div>

                    <div>
                      <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: '#475569', marginBottom: '0.25rem' }}>
                        Thứ hạng tần suất (COCA Rank)
                      </label>
                      <input
                        type="number"
                        {...itemForm.register('frequencyRank')}
                        style={{ width: '100%', padding: '0.4rem 0.65rem', borderRadius: '0.4rem', border: '1px solid #cbd5e1', fontSize: '0.85rem' }}
                      />
<FieldError error={itemForm.formState.errors.frequencyRank} />
                    </div>

                    <div>
                      <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: '#475569', marginBottom: '0.25rem' }}>
                        Word Family (Gia đình từ)
                      </label>
                      <input
                        type="text"
                        {...itemForm.register('wordFamily')}
                        placeholder="VD: decide, decisive, decisively"
                        style={{ width: '100%', padding: '0.4rem 0.65rem', borderRadius: '0.4rem', border: '1px solid #cbd5e1', fontSize: '0.85rem' }}
                      />
<FieldError error={itemForm.formState.errors.wordFamily} />
                    </div>

                    <div style={{ gridColumn: '1 / -1', display: 'flex', justifyContent: 'flex-end', marginTop: '0.5rem' }}>
                      <button
                        type="submit"
                        style={{
                          background: '#2563eb',
                          color: 'white',
                          border: 'none',
                          padding: '0.5rem 1.25rem',
                          borderRadius: '0.5rem',
                          fontWeight: 700,
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '0.35rem',
                        }}
                      >
                        <Save size={16} /> Lưu thông tin từ
                      </button>
                    </div>
                  </form>

                  {/* Senses Editor */}
                  <div style={{ borderTop: '1px solid #e2e8f0', paddingTop: '1.25rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
                      <h4 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800, color: '#0f172a' }}>
                        Các nét nghĩa (Senses)
                      </h4>
                      <button
                        type="button"
                        onClick={handleOpenAddSense}
                        style={{
                          background: '#2563eb',
                          color: 'white',
                          border: 'none',
                          borderRadius: '0.45rem',
                          padding: '0.35rem 0.75rem',
                          fontSize: '0.8rem',
                          fontWeight: 700,
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '0.3rem',
                        }}
                      >
                        <Plus size={14} /> Thêm nét nghĩa
                      </button>
                    </div>

                    {selectedItemDetail.senses.map((s) => (
                      <div
                        key={s.id}
                        style={{
                          border: editingSenseId === s.id ? '2px solid #2563eb' : '1px solid #cbd5e1',
                          borderRadius: '0.75rem',
                          padding: '1rem',
                          marginBottom: '0.75rem',
                          background: '#f8fafc',
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                          <div>
                            <span style={{ fontWeight: 800, color: '#0f172a' }}>
                              {s.vietnameseMeaning || s.englishDefinition}
                            </span>
                            {s.cefrLevel && (
                              <span style={{ marginLeft: '0.5rem', background: '#dbeafe', color: '#1e40af', padding: '0.1rem 0.4rem', borderRadius: '4px', fontSize: '0.75rem', fontWeight: 700 }}>
                                {s.cefrLevel}
                              </span>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingSenseId(s.id)
                              senseForm.reset({
                                cefrLevel: s.cefrLevel || 'B1',
                                topicId: s.topicId || '',
                                register: s.register || '',
                                grammarNote: s.grammarNote || '',
                                usageNote: s.usageNote || '',
                                exampleTranslation: s.exampleTranslation || '',
                              })
                            }}
                            style={{
                              background: '#ffffff',
                              border: '1px solid #cbd5e1',
                              borderRadius: '0.4rem',
                              padding: '0.25rem 0.6rem',
                              fontSize: '0.75rem',
                              fontWeight: 700,
                              cursor: 'pointer',
                            }}
                          >
                            Chỉnh sửa
                          </button>
                        </div>

                        {editingSenseId === s.id && (
                          <form onSubmit={senseForm.handleSubmit(handleSaveSense)} style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '0.75rem', marginTop: '0.75rem' }}>
                            <TopicSearchPicker value={senseTopicId || ''} onChange={(id) => senseForm.setValue('topicId', id, { shouldDirty: true })} />
                            <div>
                              <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: '#475569' }}>CEFR Level</label>
                              <select
                                {...senseForm.register('cefrLevel')}
                                style={{ width: '100%', padding: '0.35rem', borderRadius: '0.4rem', border: '1px solid #cbd5e1' }}
                              >
                                <option value="A1">A1</option>
                                <option value="A2">A2</option>
                                <option value="B1">B1</option>
                                <option value="B2">B2</option>
                                <option value="C1">C1</option>
                                <option value="C2">C2</option>
                              </select>
                            </div>

                            <div>
                              <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: '#475569' }}>Chủ đề (Topic)</label>
                              <select
                                {...senseForm.register('topicId')}
                                style={{ width: '100%', padding: '0.35rem', borderRadius: '0.4rem', border: '1px solid #cbd5e1' }}
                              >
                                <option value="">— Không chọn —</option>
                                {topics.map((t) => (
                                  <option key={t.id} value={t.id}>
                                    {t.nameVi || t.name}
                                  </option>
                                ))}
                              </select>
                            </div>

                            <div>
                              <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: '#475569' }}>Register (Văn phong)</label>
                              <input
                                type="text"
                                {...senseForm.register('register')}
                                placeholder="Formal, Academic..."
                                style={{ width: '100%', padding: '0.35rem', borderRadius: '0.4rem', border: '1px solid #cbd5e1' }}
                              />
<FieldError error={senseForm.formState.errors.register} />
                            </div>

                            <div style={{ gridColumn: '1 / -1' }}>
                              <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: '#475569' }}>Ghi chú ngữ pháp</label>
                              <input
                                type="text"
                                {...senseForm.register('grammarNote')}
                                style={{ width: '100%', padding: '0.35rem', borderRadius: '0.4rem', border: '1px solid #cbd5e1' }}
                              />
<FieldError error={senseForm.formState.errors.grammarNote} />
                            </div>

                            <div style={{ gridColumn: '1 / -1' }}>
                              <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: '#475569' }}>Dịch ví dụ mẫu</label>
                              <input
                                type="text"
                                {...senseForm.register('exampleTranslation')}
                                style={{ width: '100%', padding: '0.35rem', borderRadius: '0.4rem', border: '1px solid #cbd5e1' }}
                              />
<FieldError error={senseForm.formState.errors.exampleTranslation} />
                            </div>

                            <div style={{ gridColumn: '1 / -1', display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
                              <button
                                type="submit"
                                style={{
                                  background: '#16a34a',
                                  color: 'white',
                                  border: 'none',
                                  padding: '0.4rem 1rem',
                                  borderRadius: '0.4rem',
                                  fontWeight: 700,
                                  fontSize: '0.8rem',
                                  cursor: 'pointer',
                                }}
                              >
                                Lưu nét nghĩa
                              </button>
                            </div>
                          </form>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div style={{ textAlign: 'center', padding: '4rem 1rem', color: '#64748b' }}>
                  <BookOpen size={48} style={{ opacity: 0.3, margin: '0 auto 1rem' }} />
                  <p style={{ margin: 0 }}>Chọn một từ vựng ở cột bên trái để bắt đầu chỉnh sửa.</p>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ---------------- TAB 2: TOPICS CRUD ---------------- */}
        {tab === 'TOPICS' && (
          <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '1rem', padding: '1.5rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 800, color: '#0f172a' }}>
                  Danh sách chủ đề từ vựng ({topicList.total ?? '…'})
                </h3>
              </div>
              <button
                type="button"
                onClick={handleOpenCreateTopic}
                style={{
                  background: '#2563eb',
                  color: 'white',
                  border: 'none',
                  padding: '0.5rem 1rem',
                  borderRadius: '0.5rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.35rem',
                }}
              >
                <Plus size={16} /> Tạo chủ đề mới
              </button>
            </div>

            {topicList.status === 'error' ? <AdminError message={topicList.error ?? 'Không tải được chủ đề.'} onRetry={topicList.reload} /> : null}
            <InfiniteCount items={topics.length} total={topicList.total} noun="chủ đề" />
            {loadingTopics ? (
              <Loading label="Đang tải chủ đề…" />
            ) : (
              <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.9rem' }}>
                <thead>
                  <tr style={{ borderBottom: '2px solid #e2e8f0', color: '#475569' }}>
                    <th style={{ padding: '0.75rem 0.5rem' }}>Thứ tự</th>
                    <th style={{ padding: '0.75rem 0.5rem' }}>Tên tiếng Việt</th>
                    <th style={{ padding: '0.75rem 0.5rem' }}>Tên tiếng Anh</th>
                    <th style={{ padding: '0.75rem 0.5rem' }}>Slug</th>
                    <th style={{ padding: '0.75rem 0.5rem' }}>Số từ</th>
                    <th style={{ padding: '0.75rem 0.5rem', textAlign: 'right' }}>Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {!topics.length ? <tr><td colSpan={6}>Không có chủ đề khớp từ khóa.</td></tr> : null}
                  {topics.map((t) => (
                    <tr key={t.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                      <td style={{ padding: '0.75rem 0.5rem', fontWeight: 700, color: '#64748b' }}>{t.sortOrder}</td>
                      <td style={{ padding: '0.75rem 0.5rem', fontWeight: 800, color: '#0f172a' }}>{t.nameVi}</td>
                      <td style={{ padding: '0.75rem 0.5rem', color: '#334155' }}>{t.name}</td>
                      <td style={{ padding: '0.75rem 0.5rem', color: '#64748b', fontFamily: 'monospace' }}>{t.slug}</td>
                      <td style={{ padding: '0.75rem 0.5rem' }}>
                        <span style={{ background: '#eff6ff', color: '#1e40af', padding: '0.15rem 0.5rem', borderRadius: '999px', fontSize: '0.75rem', fontWeight: 700 }}>
                          {t.wordCount} từ
                        </span>
                      </td>
                      <td style={{ padding: '0.75rem 0.5rem', textAlign: 'right' }}>
                        <div style={{ display: 'inline-flex', gap: '0.5rem' }}>
                          <button
                            type="button"
                            onClick={() => handleOpenEditTopic(t)}
                            style={{ background: '#f1f5f9', border: 'none', padding: '0.35rem 0.6rem', borderRadius: '0.4rem', cursor: 'pointer' }}
                            title="Sửa chủ đề"
                          >
                            <Edit2 size={14} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteTopic(t.id, t.nameVi || t.name)}
                            style={{ background: '#fee2e2', color: '#dc2626', border: 'none', padding: '0.35rem 0.6rem', borderRadius: '0.4rem', cursor: 'pointer' }}
                            title="Xóa chủ đề"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            <InfiniteSentinel hasMore={topicList.hasMore} itemCount={topics.length} loadingMore={topicList.loadingMore} moreError={topicList.moreError} noun="chủ đề" onReachEnd={topicList.loadMore} onRetry={topicList.retryMore} resetKey={keyword} />
          </div>
        )}

        {/* ---------------- TAB 3: SETS CRUD & REORDERING ---------------- */}
        {tab === 'SETS' && (
          <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '1rem', padding: '1.5rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 800, color: '#0f172a' }}>
                  Danh sách bộ từ vựng ({setList.total ?? '…'})
                </h3>
              </div>
              <button
                type="button"
                onClick={handleOpenCreateSet}
                style={{
                  background: '#2563eb',
                  color: 'white',
                  border: 'none',
                  padding: '0.5rem 1rem',
                  borderRadius: '0.5rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.35rem',
                }}
              >
                <Plus size={16} /> Tạo bộ từ mới
              </button>
            </div>

            {setList.status === 'error' ? <AdminError message={setList.error ?? 'Không tải được bộ từ.'} onRetry={setList.reload} /> : null}
            <InfiniteCount items={sets.length} total={setList.total} noun="bộ từ" />
            {loadingSets ? (
              <Loading label="Đang tải bộ từ…" />
            ) : (
              <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.9rem' }}>
                <thead>
                  <tr style={{ borderBottom: '2px solid #e2e8f0', color: '#475569' }}>
                    <th style={{ padding: '0.75rem 0.5rem' }}>Tiêu đề</th>
                    <th style={{ padding: '0.75rem 0.5rem' }}>Loại</th>
                    <th style={{ padding: '0.75rem 0.5rem' }}>CEFR / Band</th>
                    <th style={{ padding: '0.75rem 0.5rem' }}>Số từ</th>
                    <th style={{ padding: '0.75rem 0.5rem' }}>Trạng thái</th>
                    <th style={{ padding: '0.75rem 0.5rem', textAlign: 'right' }}>Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {!sets.length ? <tr><td colSpan={6}>Không có bộ từ khớp từ khóa.</td></tr> : null}
                  {sets.map((s) => (
                    <tr key={s.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                      <td style={{ padding: '0.75rem 0.5rem', fontWeight: 800, color: '#0f172a' }}>{s.title}</td>
                      <td style={{ padding: '0.75rem 0.5rem' }}>
                        <span style={{ fontSize: '0.75rem', fontWeight: 700, padding: '0.15rem 0.5rem', borderRadius: '4px', background: s.kind === 'BAND' ? '#dbeafe' : '#fef3c7', color: s.kind === 'BAND' ? '#1e40af' : '#92400e' }}>
                          {s.kind}
                        </span>
                      </td>
                      <td style={{ padding: '0.75rem 0.5rem', fontWeight: 600 }}>{formatBandRange(s.bandRange) || s.cefrLevel || '—'}</td>
                      <td style={{ padding: '0.75rem 0.5rem' }}>{s.wordCount ?? 0} từ</td>
                      <td style={{ padding: '0.75rem 0.5rem' }}>
                        <span style={{ fontSize: '0.75rem', fontWeight: 700, color: s.status === 'ACTIVE' ? '#16a34a' : '#94a3b8' }}>
                          {s.status}
                        </span>
                      </td>
                      <td style={{ padding: '0.75rem 0.5rem', textAlign: 'right' }}>
                        <div style={{ display: 'inline-flex', gap: '0.5rem' }}>
                          <button
                            type="button"
                            onClick={() => handleOpenReorder(s.id)}
                            style={{ background: '#f1f5f9', border: 'none', padding: '0.35rem 0.6rem', borderRadius: '0.4rem', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '0.2rem', fontSize: '0.75rem', fontWeight: 700 }}
                            title="Sắp xếp từ trong bộ"
                          >
                            <ListOrdered size={14} /> Sắp xếp
                          </button>
                          <button
                            type="button"
                            onClick={() => handleOpenEditSet(s)}
                            style={{ background: '#f1f5f9', border: 'none', padding: '0.35rem 0.6rem', borderRadius: '0.4rem', cursor: 'pointer' }}
                            title="Sửa bộ từ"
                          >
                            <Edit2 size={14} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteSet(s.id, s.title)}
                            style={{ background: '#fee2e2', color: '#dc2626', border: 'none', padding: '0.35rem 0.6rem', borderRadius: '0.4rem', cursor: 'pointer' }}
                            title="Xóa bộ từ"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            <InfiniteSentinel hasMore={setList.hasMore} itemCount={sets.length} loadingMore={setList.loadingMore} moreError={setList.moreError} noun="bộ từ" onReachEnd={setList.loadMore} onRetry={setList.retryMore} resetKey={keyword} />
          </div>
        )}
      </div>

      {/* Topic Modal */}
      {isTopicModalOpen && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100 }}>
          <div style={{ background: 'white', borderRadius: '1rem', width: '90%', maxWidth: '480px', padding: '1.5rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 800 }}>
                {editingTopicId ? 'Chỉnh sửa chủ đề' : 'Tạo chủ đề mới'}
              </h3>
              <button type="button" onClick={() => setIsTopicModalOpen(false)} style={{ background: 'none', border: 'none', cursor: 'pointer' }}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={topicForm.handleSubmit(handleSaveTopic)} style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '0.2rem' }}>Tên tiếng Việt<Required /></label>
                <input type="text" {...topicForm.register('nameVi')} placeholder="VD: Môi trường" style={{ width: '100%', padding: '0.45rem', borderRadius: '0.4rem', border: '1px solid #cbd5e1' }} />
<FieldError error={topicForm.formState.errors.nameVi} />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '0.2rem' }}>Tên tiếng Anh<Required /></label>
                <input type="text" {...topicForm.register('name')} placeholder="VD: Environment" style={{ width: '100%', padding: '0.45rem', borderRadius: '0.4rem', border: '1px solid #cbd5e1' }} />
<FieldError error={topicForm.formState.errors.name} />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '0.2rem' }}>Slug (URL identifier)<Required /></label>
                <input type="text" {...topicForm.register('slug')} placeholder="VD: environment" style={{ width: '100%', padding: '0.45rem', borderRadius: '0.4rem', border: '1px solid #cbd5e1' }} />
<FieldError error={topicForm.formState.errors.slug} />
              </div>
              <div>
                <label htmlFor="topic-cover" style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '0.2rem' }}>Ảnh bìa chủ đề</label>
                <input id="topic-cover" type="file" accept="image/png,image/jpeg,image/webp" disabled={uploadingTopicCover} onChange={(event) => handleTopicCoverUpload(event.target.files?.[0])} />
                {topicCoverPreview && <img src={topicCoverPreview} alt="Xem trước ảnh bìa chủ đề" style={{ display: 'block', maxWidth: '100%', maxHeight: '8rem', objectFit: 'cover', marginTop: '0.5rem' }} />}
                {topicCoverPreview && <button type="button" onClick={() => { topicForm.setValue('coverKey', null, { shouldDirty: true }); setTopicCoverPreview(null) }} style={{ marginTop: '0.4rem' }}>Xóa ảnh bìa</button>}
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '0.2rem' }}>Thứ tự hiển thị</label>
                <input type="number" {...topicForm.register('sortOrder')} style={{ width: '100%', padding: '0.45rem', borderRadius: '0.4rem', border: '1px solid #cbd5e1' }} />
<FieldError error={topicForm.formState.errors.sortOrder} />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '0.5rem' }}>
                <button type="button" onClick={() => setIsTopicModalOpen(false)} style={{ padding: '0.5rem 1rem', borderRadius: '0.4rem', border: '1px solid #cbd5e1', background: 'white', cursor: 'pointer' }}>
                  Hủy
                </button>
                <button type="submit" style={{ padding: '0.5rem 1.25rem', borderRadius: '0.4rem', border: 'none', background: '#2563eb', color: 'white', fontWeight: 700, cursor: 'pointer' }}>
                  Lưu
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Set Modal */}
      {isSetModalOpen && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100 }}>
          <div style={{ background: 'white', borderRadius: '1rem', width: '90%', maxWidth: '500px', padding: '1.5rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 800 }}>
                {editingSetId ? 'Chỉnh sửa bộ từ vựng' : 'Tạo bộ từ vựng mới'}
              </h3>
              <button type="button" onClick={() => setIsSetModalOpen(false)} style={{ background: 'none', border: 'none', cursor: 'pointer' }}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={setForm.handleSubmit(handleSaveSet)} style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
              {setKind === 'TOPIC' ? <TopicSearchPicker value={setTopicId || ''} onChange={(id) => setForm.setValue('topicId', id, { shouldDirty: true })} /> : null}
              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '0.2rem' }}>Tiêu đề bộ từ<Required /></label>
                <input type="text" {...setForm.register('title')} placeholder="VD: Từ vựng Band 6.5 - 7.5" style={{ width: '100%', padding: '0.45rem', borderRadius: '0.4rem', border: '1px solid #cbd5e1' }} />
<FieldError error={setForm.formState.errors.title} />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '0.2rem' }}>Mô tả</label>
                <textarea {...setForm.register('description')} rows={3} style={{ width: '100%', padding: '0.45rem', borderRadius: '0.4rem', border: '1px solid #cbd5e1' }} />
<FieldError error={setForm.formState.errors.description} />
              </div>
              <div>
                <label htmlFor="set-cover" style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '0.2rem' }}>Ảnh bìa bộ từ</label>
                <input id="set-cover" type="file" accept="image/png,image/jpeg,image/webp" disabled={uploadingSetCover} onChange={(event) => handleSetCoverUpload(event.target.files?.[0])} />
                {setCoverPreview && <img src={setCoverPreview} alt="Xem trước ảnh bìa bộ từ" style={{ display: 'block', maxWidth: '100%', maxHeight: '8rem', objectFit: 'cover', marginTop: '0.5rem' }} />}
                {setCoverPreview && <button type="button" onClick={() => { setForm.setValue('coverKey', null, { shouldDirty: true }); setSetCoverPreview(null) }} style={{ marginTop: '0.4rem' }}>Xóa ảnh bìa</button>}
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '0.75rem' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '0.2rem' }}>Loại bộ từ</label>
                  <select {...setForm.register('kind')} style={{ width: '100%', padding: '0.45rem', borderRadius: '0.4rem', border: '1px solid #cbd5e1' }}>
                    <option value="BAND">BAND (Theo band điểm)</option>
                    <option value="TOPIC">TOPIC (Theo chủ đề)</option>
                  </select>
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '0.2rem' }}>CEFR Level</label>
                  <select {...setForm.register('cefrLevel')} style={{ width: '100%', padding: '0.45rem', borderRadius: '0.4rem', border: '1px solid #cbd5e1' }}>
                    <option value="A1">A1</option>
                    <option value="A2">A2</option>
                    <option value="B1">B1</option>
                    <option value="B2">B2</option>
                    <option value="C1">C1</option>
                    <option value="C2">C2</option>
                  </select>
                </div>
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '0.2rem' }}>Thứ tự hiển thị</label>
                <input type="number" {...setForm.register('sortOrder')} style={{ width: '100%', padding: '0.45rem', borderRadius: '0.4rem', border: '1px solid #cbd5e1' }} />
<FieldError error={setForm.formState.errors.sortOrder} />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '0.5rem' }}>
                <button type="button" onClick={() => setIsSetModalOpen(false)} style={{ padding: '0.5rem 1rem', borderRadius: '0.4rem', border: '1px solid #cbd5e1', background: 'white', cursor: 'pointer' }}>
                  Hủy
                </button>
                <button type="submit" style={{ padding: '0.5rem 1.25rem', borderRadius: '0.4rem', border: 'none', background: '#2563eb', color: 'white', fontWeight: 700, cursor: 'pointer' }}>
                  Lưu
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Reordering Modal */}
      {reorderSetId && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100 }}>
          <div style={{ background: 'white', borderRadius: '1rem', width: '90%', maxWidth: '560px', maxHeight: '85vh', display: 'flex', flexDirection: 'column', padding: '1.5rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
              <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 800 }}>
                Quản lý & sắp xếp từ trong bộ ({reorderItems.length})
              </h3>
              <button type="button" onClick={() => setReorderSetId(null)} style={{ background: 'none', border: 'none', cursor: 'pointer' }}>
                <X size={18} />
              </button>
            </div>

            <VocabularySetWords setId={reorderSetId} />

          </div>
        </div>
      )}

      {/* Create Word Modal */}
      {isCreateWordModalOpen && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100 }}>
          <div style={{ background: 'white', borderRadius: '1rem', width: '90%', maxWidth: '540px', maxHeight: '90vh', overflowY: 'auto', padding: '1.5rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 800 }}>Tạo từ vựng mới</h3>
              <button type="button" onClick={() => setIsCreateWordModalOpen(false)} style={{ background: 'none', border: 'none', cursor: 'pointer' }}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleCreateWord} style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              <div>
                <label htmlFor="new-word-lemma" style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '0.2rem' }}>Từ gốc (Lemma)<Required /></label>
                <input
                  id="new-word-lemma"
                  type="text"
                  value={newWordForm.lemma}
                  onChange={(e) => setNewWordForm((f) => ({ ...f, lemma: e.target.value }))}
                  placeholder="VD: resilient"
                  style={{ width: '100%', padding: '0.45rem', borderRadius: '0.4rem', border: '1px solid #cbd5e1' }}
                />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                <div>
                  <label htmlFor="new-word-ipa-uk" style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '0.2rem' }}>Phiên âm UK</label>
                  <input
                    id="new-word-ipa-uk"
                    type="text"
                    value={newWordForm.ipaUk}
                    onChange={(e) => setNewWordForm((f) => ({ ...f, ipaUk: e.target.value }))}
                    placeholder="/rɪˈzɪl.jənt/"
                    style={{ width: '100%', padding: '0.45rem', borderRadius: '0.4rem', border: '1px solid #cbd5e1' }}
                  />
                </div>
                <div>
                  <label htmlFor="new-word-ipa-us" style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '0.2rem' }}>Phiên âm US</label>
                  <input
                    id="new-word-ipa-us"
                    type="text"
                    value={newWordForm.ipaUs}
                    onChange={(e) => setNewWordForm((f) => ({ ...f, ipaUs: e.target.value }))}
                    placeholder="/rɪˈzɪl.jənt/"
                    style={{ width: '100%', padding: '0.45rem', borderRadius: '0.4rem', border: '1px solid #cbd5e1' }}
                  />
                </div>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                <div>
                  <label htmlFor="new-word-pos" style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '0.2rem' }}>Từ loại<Required /></label>
                  <select
                    id="new-word-pos"
                    value={newWordForm.partOfSpeech}
                    onChange={(e) => setNewWordForm((f) => ({ ...f, partOfSpeech: e.target.value }))}
                    style={{ width: '100%', padding: '0.45rem', borderRadius: '0.4rem', border: '1px solid #cbd5e1' }}
                  >
                    {PART_OF_SPEECH_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>{opt.label}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="new-word-cefr" style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '0.2rem' }}>CEFR Level</label>
                  <select
                    id="new-word-cefr"
                    value={newWordForm.cefrLevel}
                    onChange={(e) => setNewWordForm((f) => ({ ...f, cefrLevel: e.target.value }))}
                    style={{ width: '100%', padding: '0.45rem', borderRadius: '0.4rem', border: '1px solid #cbd5e1' }}
                  >
                    <option value="">— Không chọn —</option>
                    <option value="A1">A1</option>
                    <option value="A2">A2</option>
                    <option value="B1">B1</option>
                    <option value="B2">B2</option>
                    <option value="C1">C1</option>
                    <option value="C2">C2</option>
                  </select>
                </div>
              </div>
              <div>
                <label htmlFor="new-word-topic" style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '0.2rem' }}>Chủ đề</label>
                <select
                  id="new-word-topic"
                  value={newWordForm.topicId}
                  onChange={(e) => setNewWordForm((f) => ({ ...f, topicId: e.target.value }))}
                  style={{ width: '100%', padding: '0.45rem', borderRadius: '0.4rem', border: '1px solid #cbd5e1' }}
                >
                  <option value="">— Không chọn —</option>
                  {topics.map((t) => (
                    <option key={t.id} value={t.id}>{t.nameVi || t.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="new-word-meaning-vi" style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '0.2rem' }}>Nghĩa tiếng Việt<Required /></label>
                <input
                  id="new-word-meaning-vi"
                  type="text"
                  value={newWordForm.vietnameseMeaning}
                  onChange={(e) => setNewWordForm((f) => ({ ...f, vietnameseMeaning: e.target.value }))}
                  placeholder="VD: kiên cường, bền bỉ"
                  style={{ width: '100%', padding: '0.45rem', borderRadius: '0.4rem', border: '1px solid #cbd5e1' }}
                />
              </div>
              <div>
                <label htmlFor="new-word-def-en" style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '0.2rem' }}>Định nghĩa tiếng Anh</label>
                <input
                  id="new-word-def-en"
                  type="text"
                  value={newWordForm.englishDefinition}
                  onChange={(e) => setNewWordForm((f) => ({ ...f, englishDefinition: e.target.value }))}
                  placeholder="VD: able to recover quickly from difficulties"
                  style={{ width: '100%', padding: '0.45rem', borderRadius: '0.4rem', border: '1px solid #cbd5e1' }}
                />
              </div>
              <div>
                <label htmlFor="new-word-example" style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '0.2rem' }}>Câu ví dụ<Required /></label>
                <textarea
                  id="new-word-example"
                  rows={2}
                  value={newWordForm.exampleSentence}
                  onChange={(e) => setNewWordForm((f) => ({ ...f, exampleSentence: e.target.value }))}
                  placeholder="VD: Communities must build resilient infrastructure."
                  style={{ width: '100%', padding: '0.45rem', borderRadius: '0.4rem', border: '1px solid #cbd5e1' }}
                />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '0.5rem' }}>
                <button type="button" onClick={() => setIsCreateWordModalOpen(false)} style={{ padding: '0.5rem 1rem', borderRadius: '0.4rem', border: '1px solid #cbd5e1', background: 'white', cursor: 'pointer' }}>
                  Hủy
                </button>
                <button type="submit" disabled={creatingWord} style={{ padding: '0.5rem 1.25rem', borderRadius: '0.4rem', border: 'none', background: '#2563eb', color: 'white', fontWeight: 700, cursor: 'pointer' }}>
                  {creatingWord ? 'Đang tạo...' : 'Tạo từ'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Sense Modal */}
      {isAddSenseModalOpen && selectedItemDetail && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100 }}>
          <div style={{ background: 'white', borderRadius: '1rem', width: '90%', maxWidth: '500px', maxHeight: '90vh', overflowY: 'auto', padding: '1.5rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 800 }}>
                Thêm nét nghĩa cho "{selectedItemDetail.lemma}"
              </h3>
              <button type="button" onClick={() => setIsAddSenseModalOpen(false)} style={{ background: 'none', border: 'none', cursor: 'pointer' }}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleAddSense} style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                <div>
                  <label htmlFor="add-sense-pos" style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '0.2rem' }}>Từ loại<Required /></label>
                  <select
                    id="add-sense-pos"
                    value={newSenseForm.partOfSpeech}
                    onChange={(e) => setNewSenseForm((f) => ({ ...f, partOfSpeech: e.target.value }))}
                    style={{ width: '100%', padding: '0.45rem', borderRadius: '0.4rem', border: '1px solid #cbd5e1' }}
                  >
                    {PART_OF_SPEECH_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>{opt.label}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="add-sense-cefr" style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '0.2rem' }}>CEFR Level</label>
                  <select
                    id="add-sense-cefr"
                    value={newSenseForm.cefrLevel}
                    onChange={(e) => setNewSenseForm((f) => ({ ...f, cefrLevel: e.target.value }))}
                    style={{ width: '100%', padding: '0.45rem', borderRadius: '0.4rem', border: '1px solid #cbd5e1' }}
                  >
                    <option value="">— Không chọn —</option>
                    <option value="A1">A1</option>
                    <option value="A2">A2</option>
                    <option value="B1">B1</option>
                    <option value="B2">B2</option>
                    <option value="C1">C1</option>
                    <option value="C2">C2</option>
                  </select>
                </div>
              </div>
              <div>
                <label htmlFor="add-sense-topic" style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '0.2rem' }}>Chủ đề</label>
                <select
                  id="add-sense-topic"
                  value={newSenseForm.topicId}
                  onChange={(e) => setNewSenseForm((f) => ({ ...f, topicId: e.target.value }))}
                  style={{ width: '100%', padding: '0.45rem', borderRadius: '0.4rem', border: '1px solid #cbd5e1' }}
                >
                  <option value="">— Không chọn —</option>
                  {topics.map((t) => (
                    <option key={t.id} value={t.id}>{t.nameVi || t.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="add-sense-meaning-vi" style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '0.2rem' }}>Nghĩa tiếng Việt<Required /></label>
                <input
                  id="add-sense-meaning-vi"
                  type="text"
                  value={newSenseForm.vietnameseMeaning}
                  onChange={(e) => setNewSenseForm((f) => ({ ...f, vietnameseMeaning: e.target.value }))}
                  placeholder="VD: có khả năng đàn hồi"
                  style={{ width: '100%', padding: '0.45rem', borderRadius: '0.4rem', border: '1px solid #cbd5e1' }}
                />
              </div>
              <div>
                <label htmlFor="add-sense-def-en" style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '0.2rem' }}>Định nghĩa tiếng Anh</label>
                <input
                  id="add-sense-def-en"
                  type="text"
                  value={newSenseForm.englishDefinition}
                  onChange={(e) => setNewSenseForm((f) => ({ ...f, englishDefinition: e.target.value }))}
                  placeholder="VD: able to return to its original shape"
                  style={{ width: '100%', padding: '0.45rem', borderRadius: '0.4rem', border: '1px solid #cbd5e1' }}
                />
              </div>
              <div>
                <label htmlFor="add-sense-example" style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '0.2rem' }}>Câu ví dụ<Required /></label>
                <textarea
                  id="add-sense-example"
                  rows={2}
                  value={newSenseForm.exampleSentence}
                  onChange={(e) => setNewSenseForm((f) => ({ ...f, exampleSentence: e.target.value }))}
                  placeholder="VD: This material is highly resilient."
                  style={{ width: '100%', padding: '0.45rem', borderRadius: '0.4rem', border: '1px solid #cbd5e1' }}
                />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '0.5rem' }}>
                <button type="button" onClick={() => setIsAddSenseModalOpen(false)} style={{ padding: '0.5rem 1rem', borderRadius: '0.4rem', border: '1px solid #cbd5e1', background: 'white', cursor: 'pointer' }}>
                  Hủy
                </button>
                <button type="submit" disabled={addingSense} style={{ padding: '0.5rem 1.25rem', borderRadius: '0.4rem', border: 'none', background: '#2563eb', color: 'white', fontWeight: 700, cursor: 'pointer' }}>
                  {addingSense ? 'Đang thêm...' : 'Thêm nghĩa'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AdminPage>
  )
}
