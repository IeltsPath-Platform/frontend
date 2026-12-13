import { z } from 'zod'
import { apiRequest, HttpError } from '@/lib/httpClient'
import { HOME_IMAGE_URLS } from './homeData'

/**
 * Public base URL for the Supabase `avatars` bucket (`Buckets/avatars/...`).
 * Supports full URLs returned by `user-service` as well as relative bucket keys stored in `learner_profiles.avatar_reference`.
 */
export const SUPABASE_AVATARS_BUCKET_URL = (
  import.meta.env.VITE_SUPABASE_AVATARS_URL
  ?? 'https://kndrsdqzbzsaiuuruqno.supabase.co/storage/v1/object/public/avatars'
).replace(/\/+$/, '')

export const examinerCertificateSchema = z.object({
  name: z.string(),
  issuer: z.string().nullish(),
  year: z.number().nullish(),
  score: z.string().nullish(),
})

export const publicExaminerSchema = z.object({
  id: z.string(),
  displayName: z.string(),
  avatarUrl: z.string().nullish(),
  bio: z.string().nullish(),
  ieltsBand: z.number().nullish(),
  certificates: z.array(examinerCertificateSchema).default([]),
  acceptingSubmissions: z.boolean().default(true),
})

export type ExaminerCertificate = z.infer<typeof examinerCertificateSchema>
export type PublicExaminer = z.infer<typeof publicExaminerSchema>

export interface EnrichedExaminer extends PublicExaminer {
  slug: string
  resolvedAvatarUrl: string
  fallbackAvatarUrl: string
  badgeLabel: string
  experienceLabel: string
}

/**
 * Resolves an examiner avatar reference into a full public URL pointing at Supabase `Buckets/avatars/...`.
 * Accepts:
 * - Full `http://` or `https://` URLs
 * - `Buckets/avatars/<key>`
 * - `avatars/<key>`
 * - `/storage/v1/object/public/avatars/<key>`
 * - `images/<userId>/<file>` or plain object key inside the `avatars` bucket
 */
export function resolveSupabaseAvatarUrl(
  rawReference: string | null | undefined,
  fallbackUrl: string = `${SUPABASE_AVATARS_BUCKET_URL}/images/00000000-0000-0000-0000-000000000003/linh-phuong.png`,
): string {
  if (!rawReference || !rawReference.trim()) return fallbackUrl
  const trimmed = rawReference.trim()
  if (/^https?:\/\//i.test(trimmed)) return trimmed

  const normalized = trimmed
    .replace(/^\/+/, '')
    .replace(/^Buckets\/avatars\/+/i, '')
    .replace(/^avatars\/+/i, '')
    .replace(/^storage\/v1\/object\/public\/avatars\/+/i, '')
    .replace(/^\/+/, '')

  if (!normalized || normalized.includes('..')) return fallbackUrl
  return `${SUPABASE_AVATARS_BUCKET_URL}/${normalized}`
}

/**
 * Teachers shown in the home page marketing row when no examiner list can be loaded. They are never used for the examiner
 * directory or a profile, which show only what `user-service` returns.
 */
export const SEEDED_EXAMINERS: readonly EnrichedExaminer[] = [
  {
    id: '00000000-0000-0000-0000-000000000003',
    slug: 'linh-phuong',
    displayName: 'THẠC SĨ LINH PHƯƠNG',
    avatarUrl: `${SUPABASE_AVATARS_BUCKET_URL}/images/00000000-0000-0000-0000-000000000003/linh-phuong.png`,
    resolvedAvatarUrl: `${SUPABASE_AVATARS_BUCKET_URL}/images/00000000-0000-0000-0000-000000000003/linh-phuong.png`,
    fallbackAvatarUrl: HOME_IMAGE_URLS.teacherLinhPhuong,
    bio: 'Thạc sĩ Đại học Kinh tế Quốc dân, Cử nhân Đại học Khoa học Ứng dụng Kymenlaakso, Phần Lan (Học bổng). Chuyên sâu chấm chữa Writing học thuật & định hướng tư duy lập luận sắc bén.',
    ieltsBand: 8.5,
    badgeLabel: 'LISTENING 8.5',
    experienceLabel: '12 Năm Kinh Nghiệm Giảng Dạy',
    acceptingSubmissions: true,
    certificates: [
      { name: 'IELTS Academic', issuer: 'IDP Education', year: 2023, score: '8.5 Overall (Listening 8.5)' },
      { name: 'CELTA', issuer: 'Cambridge Assessment English', year: 2018, score: 'Pass A' },
      { name: 'Master of Economics & Management', issuer: 'National Economics University', year: 2016, score: 'Distinction' },
    ],
  },
  {
    id: '00000000-0000-0000-0000-000000000004',
    slug: 'yen-chi',
    displayName: 'GIẢNG VIÊN YẾN CHI',
    avatarUrl: `${SUPABASE_AVATARS_BUCKET_URL}/images/00000000-0000-0000-0000-000000000004/yen-chi.webp`,
    resolvedAvatarUrl: `${SUPABASE_AVATARS_BUCKET_URL}/images/00000000-0000-0000-0000-000000000004/yen-chi.webp`,
    fallbackAvatarUrl: HOME_IMAGE_URLS.teacherYenChi,
    bio: '2 lần đạt 8.5 IELTS, Đại sứ bài thi IELTS trên máy tính 2023 của IDP, Cố vấn Học thuật chấm chữa chuyên sâu Writing & Speaking chuẩn 4 tiêu chí.',
    ieltsBand: 8.5,
    badgeLabel: 'OVERALL 8.5',
    experienceLabel: 'Hơn 10 Năm Kinh Nghiệm Giảng Dạy Chứng Chỉ IELTS Và TOEIC',
    acceptingSubmissions: true,
    certificates: [
      { name: 'IELTS Academic (2x 8.5)', issuer: 'IDP Education', year: 2023, score: '8.5 Overall' },
      { name: 'IDP Computer-Delivered IELTS Ambassador', issuer: 'IDP Vietnam', year: 2023, score: 'Ambassador' },
      { name: 'TESOL International Certificate', issuer: 'Arizona State University', year: 2019, score: 'High Distinction' },
    ],
  },
  {
    id: '00000000-0000-0000-0000-000000000005',
    slug: 'thu-trang',
    displayName: 'GIẢNG VIÊN THU TRANG',
    avatarUrl: `${SUPABASE_AVATARS_BUCKET_URL}/images/00000000-0000-0000-0000-000000000005/thu-trang.webp`,
    resolvedAvatarUrl: `${SUPABASE_AVATARS_BUCKET_URL}/images/00000000-0000-0000-0000-000000000005/thu-trang.webp`,
    fallbackAvatarUrl: HOME_IMAGE_URLS.teacherThuTrang,
    bio: 'Cử nhân xuất sắc Đại học Kinh tế Quốc dân, Thành viên dự án nâng cao năng lực ngoại ngữ cho giáo viên. Tận tâm sửa từng lỗi ngữ pháp và phát âm cho học viên.',
    ieltsBand: 8.5,
    badgeLabel: 'OVERALL 8.5',
    experienceLabel: '4+ Năm Kinh Nghiệm Giảng Dạy IELTS',
    acceptingSubmissions: true,
    certificates: [
      { name: 'IELTS Academic', issuer: 'British Council', year: 2023, score: '8.5 Overall' },
      { name: 'TESOL Methodology Specialist', issuer: 'Cambridge English', year: 2021, score: 'Grade A' },
      { name: 'Bachelor of Excellence', issuer: 'National Economics University', year: 2020, score: 'Honours' },
    ],
  },
]

const FALLBACK_PORTRAITS = [
  {
    supabase: `${SUPABASE_AVATARS_BUCKET_URL}/images/00000000-0000-0000-0000-000000000003/linh-phuong.png`,
    local: HOME_IMAGE_URLS.teacherLinhPhuong,
  },
  {
    supabase: `${SUPABASE_AVATARS_BUCKET_URL}/images/00000000-0000-0000-0000-000000000004/yen-chi.webp`,
    local: HOME_IMAGE_URLS.teacherYenChi,
  },
  {
    supabase: `${SUPABASE_AVATARS_BUCKET_URL}/images/00000000-0000-0000-0000-000000000005/thu-trang.webp`,
    local: HOME_IMAGE_URLS.teacherThuTrang,
  },
] as const

function slugifyName(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

/**
 * Adds the display fields to a `PublicExaminer` row. Band, biography and certificates stay exactly as the server sent
 * them, so what a learner reads and sorts by is the examiner's own record; only a missing portrait is filled in.
 */
export function enrichExaminer(raw: PublicExaminer, index = 0): EnrichedExaminer {
  const portrait = FALLBACK_PORTRAITS[index % FALLBACK_PORTRAITS.length]
  const firstCert = raw.certificates[0]
  const certSummary = firstCert
    ? [firstCert.name, firstCert.issuer, firstCert.year ? String(firstCert.year) : null, firstCert.score].filter(Boolean).join(' · ')
    : null

  return {
    ...raw,
    slug: raw.id,
    resolvedAvatarUrl: resolveSupabaseAvatarUrl(raw.avatarUrl, portrait.supabase),
    fallbackAvatarUrl: portrait.local,
    badgeLabel: raw.ieltsBand != null ? `OVERALL ${raw.ieltsBand.toFixed(1)}` : 'Chưa cập nhật band',
    experienceLabel: certSummary ?? 'Giám khảo IELTS',
    bio: raw.bio?.trim() || null,
  }
}

/** Loads the active examiners. The server lists them for signed-in accounts only, so never call this for a guest. */
export async function fetchPublicExaminers(signal?: AbortSignal): Promise<EnrichedExaminer[]> {
  const response = await apiRequest<unknown>('/api/users/examiners', { auth: true, signal })
  const parsed = z.array(publicExaminerSchema).parse(response)
  return parsed.map((item, idx) => enrichExaminer(item, idx))
}

/**
 * Loads one examiner by id or name slug together with the list it belongs to. `examiner` is null when the server has no
 * such examiner; a server that cannot answer makes the call throw.
 */
export async function fetchPublicExaminerDetail(
  idOrSlug: string,
  signal?: AbortSignal,
): Promise<{ examiner: EnrichedExaminer | null; allExaminers: EnrichedExaminer[] }> {
  const key = idOrSlug.trim().toLowerCase()
  const allExaminers = await fetchPublicExaminers(signal)
  const listed = allExaminers.find(
    (item) => item.id.toLowerCase() === key || slugifyName(item.displayName) === key,
  )
  if (listed) return { examiner: listed, allExaminers }

  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(key)
  if (!isUuid) return { examiner: null, allExaminers }
  try {
    const data = await apiRequest<unknown>(`/api/users/examiners/${key}`, { auth: true, signal })
    return { examiner: enrichExaminer(publicExaminerSchema.parse(data)), allExaminers }
  } catch (error) {
    if (error instanceof HttpError && error.status === 404) return { examiner: null, allExaminers }
    throw error
  }
}
