import { searchContent } from '../../course-drafts/api/contentSearchApi'
import { z } from 'zod'
import { apiRequest } from '@/lib/httpClient'
import { rubricSchema, rubricVersionSchema, type RubricRequest, type WritingTask } from '../types'

export async function fetchActiveRubrics(task: WritingTask, signal?: AbortSignal) {
  return z.array(rubricSchema).parse(await apiRequest<unknown>(`/api/content/rubrics?${new URLSearchParams({ task })}`, { auth: true, signal }))
}
export async function fetchDraftRubrics(task: WritingTask, signal?: AbortSignal) {
  return z.array(rubricSchema).parse(await apiRequest<unknown>(`/api/content/admin/rubrics?${new URLSearchParams({ task })}`, { auth: true, signal }))
}
export async function fetchRubricVersions(code: string, signal?: AbortSignal) {
  return z.array(rubricVersionSchema).parse(await apiRequest<unknown>(`/api/content/admin/rubrics/versions?code=${encodeURIComponent(code)}`, { auth: true, signal }))
}
export async function createRubric(body: RubricRequest) {
  return rubricSchema.parse(await apiRequest<unknown>('/api/content/admin/rubrics', { auth: true, method: 'POST', body }))
}
export async function updateRubric(body: RubricRequest) {
  return rubricSchema.parse(await apiRequest<unknown>(`/api/content/admin/rubrics/${encodeURIComponent(body.code)}/${body.version}`, { auth: true, method: 'PUT', body }))
}
export async function activateRubric(code: string, version: number) {
  return rubricSchema.parse(await apiRequest<unknown>(`/api/content/admin/rubrics/${encodeURIComponent(code)}/${version}/activate`, { auth: true, method: 'POST' }))
}

export async function fetchAuthorRubric(code: string, version: number, signal?: AbortSignal) {
  return rubricSchema.parse(await apiRequest<unknown>('/api/content/admin/rubrics/' + encodeURIComponent(code) + '/' + version, { auth: true, signal }))
}
export async function latestRubricVersion(code: string, signal?: AbortSignal) {
  const page = await searchContent('rubrics/versions', rubricVersionSchema, { code, sort: 'versionDesc' }, null, signal, 1)
  return page.content[0]?.version ?? 0
}
