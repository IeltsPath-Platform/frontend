import { z } from 'zod'
import { apiRequest, HttpError } from '@/lib/httpClient'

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

/** A neutral portrait with the examiner's initials: an examiner without a photo must never show another person's face. */
export function initialsPortrait(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean)
  const initials = words.slice(-2).map((word) => word[0].toUpperCase()).join('')
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 340" width="320" height="340">'
    + '<circle cx="160" cy="180" r="120" fill="#fff" fill-opacity=".16"/>'
    + '<text x="160" y="180" dy=".35em" text-anchor="middle" font-family="sans-serif" font-size="96" font-weight="700" fill="#fff">'
    + `${initials.replace(/[<>&]/g, '')}</text></svg>`
  return `data:image/svg+xml,${encodeURIComponent(svg)}`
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
  fallbackUrl: string,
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
export function enrichExaminer(raw: PublicExaminer): EnrichedExaminer {
  const portrait = initialsPortrait(raw.displayName)
  const firstCert = raw.certificates[0]
  const certSummary = firstCert
    ? [firstCert.name, firstCert.issuer, firstCert.year ? String(firstCert.year) : null, firstCert.score].filter(Boolean).join(' · ')
    : null

  return {
    ...raw,
    slug: raw.id,
    resolvedAvatarUrl: resolveSupabaseAvatarUrl(raw.avatarUrl, portrait),
    fallbackAvatarUrl: portrait,
    badgeLabel: raw.ieltsBand != null ? `OVERALL ${raw.ieltsBand.toFixed(1)}` : 'Chưa cập nhật band',
    experienceLabel: certSummary ?? 'Giám khảo IELTS',
    bio: raw.bio?.trim() || null,
  }
}

/**
 * The center's lecturers as published on https://thespace.edu.vn/giao-vien-ielts, shown in the home page marketing row when
 * no examiner list can be loaded. Ids match the accounts user-service seeds, so a card opens the same person's profile.
 * They are never used for the examiner directory or a profile, which show only what `user-service` returns.
 */
export const SEEDED_EXAMINERS: readonly EnrichedExaminer[] = ([
  {
    id: '00000000-0000-0000-0000-000000001021',
    displayName: 'Mai Thu Trang',
    avatarUrl: `${SUPABASE_AVATARS_BUCKET_URL}/lecturers/mai-thu-trang.webp`,
    bio: 'Hơn 3 năm kinh nghiệm giảng dạy IELTS cho học viên từ 0 đến 7.0+, phụ trách đủ 4 kỹ năng Listening, Reading, Writing, Speaking và Phát âm. Đạt 9.0 Listening và 9.0 Reading, tốt nghiệp loại Xuất sắc Đại học Kinh tế Quốc dân.',
    ieltsBand: 8.5,
    acceptingSubmissions: true,
    certificates: [
      { name: 'IELTS', issuer: null, year: null, score: '8.5' },
      { name: 'TESOL 150 giờ', issuer: null, year: null, score: null },
      { name: 'SAT', issuer: null, year: null, score: '1430' },
      { name: 'Chứng chỉ Nghiệp vụ Sư phạm Đại học', issuer: null, year: null, score: 'Loại Giỏi' },
      { name: 'Chứng chỉ Biên phiên dịch Anh – Việt', issuer: null, year: null, score: 'Loại Giỏi' },
      { name: 'Cử nhân Quản trị Kinh doanh bằng tiếng Anh', issuer: 'Đại học Kinh tế Quốc dân', year: null, score: 'Loại Xuất sắc' },
    ],
  },
  {
    id: '00000000-0000-0000-0000-000000001022',
    displayName: 'Lê Yến Chi',
    avatarUrl: `${SUPABASE_AVATARS_BUCKET_URL}/lecturers/le-yen-chi.webp`,
    bio: 'Hơn 10 năm kinh nghiệm đào tạo IELTS và TOEIC, từng là cố vấn học thuật tại nhiều đơn vị đào tạo ngoại ngữ. 2 lần đạt IELTS 8.5, Top 10 Đại sứ kỳ thi IELTS trên máy tính 2023 của IDP Việt Nam.',
    ieltsBand: 8.5,
    acceptingSubmissions: true,
    certificates: [
      { name: 'IELTS (2 lần)', issuer: null, year: null, score: '8.5' },
      { name: 'TOEIC Listening & Reading', issuer: null, year: null, score: '990' },
      { name: 'TOEIC Speaking & Writing', issuer: null, year: null, score: '400' },
      { name: 'Aptis', issuer: null, year: null, score: 'C2' },
      { name: 'Đại sứ IELTS trên máy tính', issuer: 'IDP Việt Nam', year: 2023, score: null },
      { name: 'PMI-ACP', issuer: null, year: null, score: null },
      { name: 'PgMP', issuer: null, year: null, score: null },
    ],
  },
  {
    id: '00000000-0000-0000-0000-000000001023',
    displayName: 'Hoàng Thị Minh Ngọc',
    avatarUrl: `${SUPABASE_AVATARS_BUCKET_URL}/lecturers/hoang-thi-minh-ngoc.webp`,
    bio: 'Hơn 10 năm kinh nghiệm giảng dạy tiếng Anh cho học sinh và người đi làm, trong đó có 3–5 năm đào tạo IELTS. Đạt Reading 8.5, Listening 8.0 và Speaking 8.0, chú trọng tính ứng dụng và sự chủ động của người học.',
    ieltsBand: 8,
    acceptingSubmissions: true,
    certificates: [
      { name: 'IELTS', issuer: null, year: 2026, score: '8.0' },
      { name: 'TESOL', issuer: null, year: null, score: null },
      { name: 'Cử nhân Kế toán Ứng dụng', issuer: 'Đại học Oxford Brookes', year: null, score: 'Danh dự hạng Nhất' },
    ],
  },
  {
    id: '00000000-0000-0000-0000-000000001024',
    displayName: 'ThS Nguyễn Phương Linh',
    avatarUrl: `${SUPABASE_AVATARS_BUCKET_URL}/lecturers/ths-nguyen-phuong-linh.webp`,
    bio: '12 năm kinh nghiệm giảng dạy, hiện là giảng viên Học viện Tài chính. Tác giả nhiều đầu sách chuyên ngành, tham gia 12 đề tài nghiên cứu khoa học và đạt Giải Ba Giải thưởng Sách Quốc gia với một tác phẩm dịch.',
    ieltsBand: 7.5,
    acceptingSubmissions: true,
    certificates: [
      { name: 'IELTS', issuer: null, year: null, score: '7.5' },
      { name: 'Thạc sĩ', issuer: 'Đại học Kinh tế Quốc dân', year: null, score: null },
      { name: 'Cử nhân (học bổng)', issuer: 'Đại học Khoa học Ứng dụng Kymenlaakso, Phần Lan', year: null, score: null },
      { name: 'Chứng chỉ Nghiệp vụ Sư phạm', issuer: 'Đại học Sư phạm Hà Nội', year: 2019, score: null },
    ],
  },
  {
    id: '00000000-0000-0000-0000-000000001025',
    displayName: 'Nguyễn Thị Yến Yến',
    avatarUrl: `${SUPABASE_AVATARS_BUCKET_URL}/lecturers/nguyen-thi-yen-yen.webp`,
    bio: 'Hơn 5 năm kinh nghiệm giảng dạy, đào tạo và học thuật. Được đào tạo tại Học viện Ngoại giao và Trường Đại học Ngoại ngữ – ĐHQGHN, chú trọng tư duy ngôn ngữ, khả năng lập luận và diễn đạt mạch lạc bằng tiếng Anh.',
    ieltsBand: 7.5,
    acceptingSubmissions: true,
    certificates: [
      { name: 'IELTS', issuer: null, year: null, score: '7.5' },
      { name: 'Chứng chỉ Nghiệp vụ Sư phạm', issuer: null, year: null, score: null },
    ],
  },
  {
    id: '00000000-0000-0000-0000-000000001026',
    displayName: 'Tưởng Phương Linh',
    avatarUrl: `${SUPABASE_AVATARS_BUCKET_URL}/lecturers/tuong-phuong-linh.webp`,
    bio: 'Hơn 4 năm kinh nghiệm giảng dạy, đào tạo và học thuật, đạt 9.0 Listening. Được đào tạo tại Học viện Ngoại giao và Trường Đại học Ngoại ngữ – ĐHQGHN, giúp học viên hiểu bản chất kiến thức và nhận diện lỗi sai.',
    ieltsBand: 7.5,
    acceptingSubmissions: true,
    certificates: [
      { name: 'IELTS', issuer: null, year: null, score: '7.5' },
      { name: 'Chứng chỉ Nghiệp vụ Sư phạm', issuer: null, year: null, score: null },
    ],
  },
] satisfies PublicExaminer[]).map(enrichExaminer)

/** Loads the active examiners. The server lists them for signed-in accounts only, so never call this for a guest. */
export async function fetchPublicExaminers(signal?: AbortSignal): Promise<EnrichedExaminer[]> {
  const response = await apiRequest<unknown>('/api/users/examiners', { auth: true, signal })
  const parsed = z.array(publicExaminerSchema).parse(response)
  return parsed.map(enrichExaminer)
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
