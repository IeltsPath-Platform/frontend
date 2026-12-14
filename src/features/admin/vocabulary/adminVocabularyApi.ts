import { apiRequest } from '@/lib/httpClient'
import { cursorSearchParams, type CursorPage } from '../lib/cursorPage'
import type { VocabularyCatalogItem, VocabularyItemDetail, VocabularyTopic, VocabularySetSummary } from '@/features/vocabulary/api/notebookApi'
const BASE = '/api/content/admin/vocabulary'
export interface AdminTopic extends VocabularyTopic { status: 'ACTIVE' | 'INACTIVE' }
export interface AdminSet extends VocabularySetSummary { topicId: string | null }
export const adminVocabularyApi = {
  /** Adds one meaning at the end of the set; other members are never rewritten. */
  addSetItem(setId: string, senseId: string) {
    return apiRequest<void>(`${BASE}/sets/${encodeURIComponent(setId)}/items/${encodeURIComponent(senseId)}`, { method: 'POST', auth: true })
  },
  removeSetItem(setId: string, senseId: string) {
    return apiRequest<void>(`${BASE}/sets/${encodeURIComponent(setId)}/items/${encodeURIComponent(senseId)}`, { method: 'DELETE', auth: true })
  },
  reorderVisible(setId: string, senseIds: string[]) {
    return apiRequest<void>(`${BASE}/sets/${encodeURIComponent(setId)}/items/order`, { method: 'PUT', auth: true, body: senseIds })
  },
  items(params: { q?: string; lang?: string; cefr?: string; topicId?: string; setId?: string; status?: string; sort?: string }, cursor: string | null, signal?: AbortSignal) {
    return apiRequest<CursorPage<VocabularyCatalogItem>>(`${BASE}/items/search?${cursorSearchParams(params, cursor)}`, { auth: true, signal })
  },
  topics(params: { q?: string; status?: string }, cursor: string | null, signal?: AbortSignal) {
    return apiRequest<CursorPage<AdminTopic>>(`${BASE}/topics/search?${cursorSearchParams(params, cursor)}`, { auth: true, signal })
  },
  sets(params: { q?: string; kind?: string; topicId?: string; cefr?: string; status?: string }, cursor: string | null, signal?: AbortSignal) {
    return apiRequest<CursorPage<AdminSet>>(`${BASE}/sets/search?${cursorSearchParams(params, cursor)}`, { auth: true, signal })
  },
  words(id: string, q: string, cursor: string | null, signal?: AbortSignal) {
    return apiRequest<CursorPage<VocabularyCatalogItem>>(`${BASE}/sets/${encodeURIComponent(id)}/words/search?${cursorSearchParams({ q, sort: 'SET_ORDER_ASC' }, cursor)}`, { auth: true, signal })
  },
  async item(id: string, signal?: AbortSignal) {
    const rows = await apiRequest<VocabularyItemDetail[]>(`${BASE}/items/lookup`, { method: 'POST', auth: true, body: { ids: [id] }, signal })
    if (!rows[0]) throw new Error('Không tìm thấy từ vựng.')
    return rows[0]
  },
  topicsByIds(ids: string[], signal?: AbortSignal) {
    return apiRequest<AdminTopic[]>(`${BASE}/topics/lookup`, { method: 'POST', auth: true, body: { ids }, signal })
  },
}
