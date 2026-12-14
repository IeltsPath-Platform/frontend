import { searchContent, contentSummary } from '../../course-drafts/api/contentSearchApi'
import type { ContentFilters } from '../../course-drafts/api/contentSearchApi'
import { packageListItemSchema } from '../types'
import { z } from 'zod'
import { apiRequest } from '@/lib/httpClient'
import {
  AUDIO_CONTENT_TYPES, AUDIO_MAX_BYTES, addSectionQuestionRequestSchema, audioRequestSchema, audioUploadSchema,
  contentPackageSchema, createPackageRequestSchema, packageFiltersSchema, packagePageSchema, packagePreviewSchema,
  packageSectionSchema, packageVersionSchema, passageRequestSchema, practiceSourceSchema, publicationScheduleSchema,
  publishedPackageSchema, sectionAudioSchema, sectionOrderSchema, sectionQuestionOrderSchema, sectionQuestionSchema, sectionRequestSchema,
  type AddSectionQuestionRequest, type AudioRequest, type CreatePackageRequest, type PackageFilters, type PassageRequest, type SectionRequest,
  type UpdatePackageInfoRequest, updatePackageInfoRequestSchema,
} from '../types'

const BASE = '/api/content/admin/packages'
const packagePath = (id: string) => `${BASE}/${z.guid().parse(id)}`
const sectionsPath = (id: string, versionId: string) => `${packagePath(id)}/versions/${z.guid().parse(versionId)}/sections`
const versionPath = (id: string, versionId: string) => `${packagePath(id)}/versions/${z.guid().parse(versionId)}`
const sectionPath = (id: string, versionId: string, sectionId: string) => `${sectionsPath(id, versionId)}/${z.guid().parse(sectionId)}`

export async function listPackages(filters: PackageFilters = {}, signal?: AbortSignal) {
  const params = new URLSearchParams()
  const { excludeTypes, ...rest } = packageFiltersSchema.parse(filters)
  for (const [key, value] of Object.entries(rest)) if (value !== undefined) params.set(key, String(value))
  for (const type of excludeTypes ?? []) params.append('excludeType', type)
  return packagePageSchema.parse(await apiRequest<unknown>(`${BASE}${params.size ? `?${params}` : ''}`, { auth: true, signal }))
}

export async function createPackage(body: CreatePackageRequest) {
  return contentPackageSchema.parse(await apiRequest<unknown>(BASE, { auth: true, method: 'POST', body: createPackageRequestSchema.parse(body) }))
}

export async function getPackage(id: string, signal?: AbortSignal) {
  return contentPackageSchema.parse(await apiRequest<unknown>(packagePath(id), { auth: true, signal }))
}

/** Without `rulesJson` the server starts the draft as a copy of the version learners get (empty when there is none). */
export async function createDraftVersion(id: string, rulesJson?: string) {
  const rules = rulesJson === undefined ? undefined : z.string().max(20000).refine((value) => { try { JSON.parse(value); return true } catch { return false } }).parse(rulesJson)
  return packageVersionSchema.parse(await apiRequest<unknown>(`${packagePath(id)}/versions`, { auth: true, method: 'POST', body: rules === undefined ? {} : { rulesJson: rules } }))
}

export async function addSection(id: string, versionId: string, body: SectionRequest) {
  return packageSectionSchema.parse(await apiRequest<unknown>(sectionsPath(id, versionId), { auth: true, method: 'POST', body: sectionRequestSchema.parse(body) }))
}

export async function updateSection(id: string, versionId: string, sectionId: string, body: SectionRequest) {
  return packageSectionSchema.parse(await apiRequest<unknown>(`${sectionsPath(id, versionId)}/${z.guid().parse(sectionId)}`, { auth: true, method: 'PUT', body: sectionRequestSchema.parse(body) }))
}

export async function deleteSection(id: string, versionId: string, sectionId: string) {
  z.null().parse(await apiRequest<unknown>(`${sectionsPath(id, versionId)}/${z.guid().parse(sectionId)}`, { auth: true, method: 'DELETE' }))
}

export async function reorderSections(id: string, versionId: string, sectionIds: string[]) {
  z.null().parse(await apiRequest<unknown>(`${sectionsPath(id, versionId)}/order`, { auth: true, method: 'PUT', body: sectionOrderSchema.parse({ sectionIds }) }))
}

export async function addSectionQuestion(id: string, versionId: string, sectionId: string, body: AddSectionQuestionRequest) {
  return sectionQuestionSchema.parse(await apiRequest<unknown>(`${sectionPath(id, versionId, sectionId)}/questions`, { auth: true, method: 'POST', body: addSectionQuestionRequestSchema.parse(body) }))
}

export async function removeSectionQuestion(id: string, versionId: string, sectionId: string, sectionQuestionId: string) {
  z.null().parse(await apiRequest<unknown>(`${sectionPath(id, versionId, sectionId)}/questions/${z.guid().parse(sectionQuestionId)}`, { auth: true, method: 'DELETE' }))
}

/** Moves a question of a draft section to the newest published version of the same question, in place. */
export async function moveToNewerQuestionVersion(id: string, versionId: string, sectionId: string, sectionQuestionId: string) {
  return sectionQuestionSchema.parse(await apiRequest<unknown>(`${sectionPath(id, versionId, sectionId)}/questions/${z.guid().parse(sectionQuestionId)}/newer-version`, { auth: true, method: 'PUT' }))
}

export async function reorderSectionQuestions(id: string, versionId: string, sectionId: string, sectionQuestionIds: string[]) {
  z.null().parse(await apiRequest<unknown>(`${sectionPath(id, versionId, sectionId)}/questions/order`, { auth: true, method: 'PUT', body: sectionQuestionOrderSchema.parse({ sectionQuestionIds }) }))
}

export async function updatePassage(id: string, versionId: string, sectionId: string, body: PassageRequest) {
  return z.object({ passage: z.string() }).parse(await apiRequest<unknown>(`${sectionPath(id, versionId, sectionId)}/passage`, { auth: true, method: 'PUT', body: passageRequestSchema.parse(body) }))
}

export async function deletePassage(id: string, versionId: string, sectionId: string) {
  z.null().parse(await apiRequest<unknown>(`${sectionPath(id, versionId, sectionId)}/passage`, { auth: true, method: 'DELETE' }))
}

export async function updateAudio(id: string, versionId: string, sectionId: string, body: AudioRequest) {
  return sectionAudioSchema.parse(await apiRequest<unknown>(`${sectionPath(id, versionId, sectionId)}/audio`, { auth: true, method: 'PUT', body: audioRequestSchema.parse(body) }))
}

export async function deleteAudio(id: string, versionId: string, sectionId: string) {
  z.null().parse(await apiRequest<unknown>(`${sectionPath(id, versionId, sectionId)}/audio`, { auth: true, method: 'DELETE' }))
}

/** A Premium recording is kept in the private bucket and only served through links that expire. */
export async function uploadAudio(file: File, premium = false) {
  z.file().min(1).max(AUDIO_MAX_BYTES).mime([...AUDIO_CONTENT_TYPES]).parse(file)
  const body = new FormData()
  body.append('file', file)
  const path = premium ? '/api/content/admin/media/audio?tier=PREMIUM' : '/api/content/admin/media/audio'
  return audioUploadSchema.parse(await apiRequest<unknown>(path, { auth: true, method: 'POST', body }))
}

export async function previewVersion(id: string, versionId: string, signal?: AbortSignal) {
  return packagePreviewSchema.parse(await apiRequest<unknown>(`${versionPath(id, versionId)}/preview`, { auth: true, signal }))
}

export async function publishVersion(id: string, versionId: string) {
  const packageId = z.guid().parse(id)
  return publishedPackageSchema.parse(await apiRequest<unknown>(`/api/content/packages/${packageId}/publish`, { auth: true, method: 'POST', body: { versionId: z.guid().parse(versionId) } }))
}

export async function scheduleVersion(id: string, versionId: string, publishAt: string) {
  const instant = z.iso.datetime({ offset: true }).refine((value) => Date.parse(value) > Date.now(), { message: 'Thời gian xuất bản phải ở tương lai.' }).parse(publishAt)
  return publicationScheduleSchema.parse(await apiRequest<unknown>(`${versionPath(id, versionId)}/schedule`, { auth: true, method: 'PUT', body: { publishAt: instant } }))
}

export async function cancelSchedule(id: string, versionId: string) {
  z.null().parse(await apiRequest<unknown>(`${versionPath(id, versionId)}/schedule`, { auth: true, method: 'DELETE' }))
}

export async function listSchedules(id: string, signal?: AbortSignal) {
  return z.array(publicationScheduleSchema).parse(await apiRequest<unknown>(`${packagePath(id)}/publication-schedules`, { auth: true, signal }))
}

/** Changes the title, access level, source or band pool of a package; the server refuses what the type or state forbids. */
export async function updatePackageInfo(id: string, body: UpdatePackageInfoRequest) {
  return contentPackageSchema.parse(await apiRequest<unknown>(packagePath(id), { auth: true, method: 'PATCH', body: updatePackageInfoRequestSchema.parse(body) }))
}

/** Hides a practice or placement test from learners. */
export async function archivePackage(id: string) {
  return contentPackageSchema.parse(await apiRequest<unknown>(`${packagePath(id)}/archive`, { auth: true, method: 'POST' }))
}

/** Brings a hidden practice or placement test back. */
export async function restorePackage(id: string) {
  return contentPackageSchema.parse(await apiRequest<unknown>(`${packagePath(id)}/restore`, { auth: true, method: 'POST' }))
}

export async function listPracticeSources(signal?: AbortSignal) {
  return z.array(practiceSourceSchema).parse(await apiRequest<unknown>('/api/content/practice-tests/sources', { auth: true, signal }))
}

export function searchPackages(filters: PackageFilters, cursor: string | null, signal?: AbortSignal) {
  const { page: _page, size, excludeTypes, ...rest } = filters
  void _page
  return searchContent('packages', packageListItemSchema, { ...rest, excludeType: excludeTypes }, cursor, signal, Math.min(size ?? 20, 50))
}
export function packageSummary(filters: ContentFilters, signal?: AbortSignal) { return contentSummary('packages', filters, signal) }
