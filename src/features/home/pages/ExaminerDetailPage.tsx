import { useEffect, useState, type ReactNode } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  ArrowLeft,
  ArrowRight,
  Award,
  BookOpenCheck,
  CheckCircle2,
  Compass,
  FileCheck2,
  GraduationCap,
  ShieldCheck,
  Star,
  Trophy,
  Users,
} from 'lucide-react'
import { SiteNavbar } from '@/components/SiteNavbar'
import { StatusArt } from '@/components/StatusArt'
import { Button } from '@/components/ui/button'
import { useAuthSession } from '@/features/auth/authSession'
import { ExaminerSignInPrompt } from '../components/ExaminerSignInPrompt'
import { fetchPublicExaminerDetail, type EnrichedExaminer } from '../examinerPublicApi'
import '../examiner-detail.css'

const GRADING_STEPS = [
  {
    number: '01',
    title: 'Chẩn đoán 4 tiêu chí chuẩn IDP & British Council',
    description: 'Đánh giá độc lập Task Achievement/Response, Coherence & Cohesion, Lexical Resource và Grammatical Range & Accuracy với điểm band cụ thể từng phần.',
  },
  {
    number: '02',
    title: 'Gắn thẻ lỗi trực tiếp trên từng câu văn (Inline Annotations)',
    description: 'Khoanh vùng chính xác từng cụm từ dùng sai văn phong học thuật, lỗi ngữ pháp hoặc đoạn lập luận thiếu thuyết phục ngay trên bài viết của bạn.',
  },
  {
    number: '03',
    title: 'Gợi ý nâng cấp diễn đạt lên Band 8.0+ (Band-Up Rewrites)',
    description: 'Cung cấp phương án viết lại tự nhiên, bổ sung collocations học thuật và cấu trúc câu phức giúp bài viết bứt phá điểm số.',
  },
  {
    number: '04',
    title: 'Tự động đồng bộ vào Cây tri thức & Giỏ ôn tập',
    description: 'Các mã lỗi giám khảo chỉ ra được chuyển thẳng vào lộ trình học thích ứng để bạn luyện đúng điểm yếu cho đến khi thành thạo.',
  },
] as const

const SAMPLE_CRITERIA = [
  { name: 'Task Response (TR)', score: '8.0', percent: 89 },
  { name: 'Coherence & Cohesion (CC)', score: '8.5', percent: 94 },
  { name: 'Lexical Resource (LR)', score: '8.5', percent: 94 },
  { name: 'Grammatical Range & Accuracy (GRA)', score: '8.0', percent: 89 },
] as const

interface LoadedProfile {
  key: string
  examiner: EnrichedExaminer | null
  allExaminers: readonly EnrichedExaminer[]
  failed: boolean
}

function ExaminerPageShell({ children }: { children: ReactNode }) {
  return (
    <div className="exd-page">
      <a className="skip-link" href="#exd-main">Chuyển đến nội dung chính</a>
      <SiteNavbar />
      <main id="exd-main" tabIndex={-1}>{children}</main>
    </div>
  )
}

export function ExaminerDetailPage() {
  const { mentorSlug } = useParams<{ mentorSlug: string }>()
  const currentKey = (mentorSlug ?? '').trim().toLowerCase()
  const { isLoggedIn } = useAuthSession()
  const [attempt, setAttempt] = useState(0)
  const requestKey = `${currentKey}:${attempt}`
  const [loaded, setLoaded] = useState<LoadedProfile | null>(null)

  useEffect(() => {
    if (!isLoggedIn) return
    const controller = new AbortController()
    fetchPublicExaminerDetail(currentKey, controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) setLoaded({ key: requestKey, failed: false, ...result })
      })
      .catch(() => {
        if (!controller.signal.aborted) setLoaded({ key: requestKey, examiner: null, allExaminers: [], failed: true })
      })
    return () => controller.abort()
  }, [isLoggedIn, currentKey, requestKey])

  if (!isLoggedIn) {
    return (
      <ExaminerPageShell>
        <ExaminerSignInPrompt />
      </ExaminerPageShell>
    )
  }
  if (loaded?.key !== requestKey) {
    return (
      <ExaminerPageShell>
        <p className="exd-shell exd-section" role="status">Đang tải hồ sơ chuyên gia…</p>
      </ExaminerPageShell>
    )
  }
  if (loaded.failed) {
    return (
      <ExaminerPageShell>
        <StatusArt kind="error" message="Không tải được hồ sơ chuyên gia. Vui lòng thử lại." title="Chưa tải được hồ sơ">
          <Button type="button" onClick={() => setAttempt((value) => value + 1)} className="home-orange-cta">Thử lại</Button>
        </StatusArt>
      </ExaminerPageShell>
    )
  }
  if (!loaded.examiner) {
    return (
      <ExaminerPageShell>
        <StatusArt kind="not-found" message="Chuyên gia này không tồn tại hoặc không còn hoạt động." title="Không tìm thấy chuyên gia">
          <Button asChild className="home-orange-cta"><Link to="/mentors">Xem danh sách chuyên gia</Link></Button>
        </StatusArt>
      </ExaminerPageShell>
    )
  }
  return <ExaminerProfile allExaminers={loaded.allExaminers} examiner={loaded.examiner} />
}

function ExaminerProfile({ examiner, allExaminers }: { examiner: EnrichedExaminer; allExaminers: readonly EnrichedExaminer[] }) {
  const topCert = examiner.certificates[0]

  return (
    <ExaminerPageShell>
        {/* Hero Showcase Landing Section */}
        <section className="exd-hero" aria-labelledby="exd-hero-title">
          <span className="exd-hero-orb exd-hero-orb--one" aria-hidden="true" />
          <span className="exd-hero-orb exd-hero-orb--two" aria-hidden="true" />

          <div className="exd-shell">
            <div className="exd-top-bar">
              <nav className="exd-breadcrumb" aria-label="Đường dẫn trang">
                <Link to="/home#home-mentors">
                  <ArrowLeft size={15} aria-hidden="true" /> Trang chủ
                </Link>
                <span aria-hidden="true">/</span>
                <Link to="/mentors">Đội ngũ Chuyên gia</Link>
                <span aria-hidden="true">/</span>
                <span className="exd-breadcrumb-current">{examiner.displayName}</span>
              </nav>

              <div className="exd-quick-switcher" role="navigation" aria-label="Chuyển nhanh giảng viên">
                {allExaminers.map((member) => {
                  const active = member.id === examiner.id
                  return (
                    <Link
                      key={member.id}
                      to={`/mentors/${member.id}`}
                      className={`exd-switcher-pill${active ? ' is-active' : ''}`}
                      aria-current={active ? 'page' : undefined}
                    >
                      <img
                        src={member.resolvedAvatarUrl}
                        alt=""
                        width="26"
                        height="26"
                        decoding="async"
                        onError={(event) => {
                          const img = event.currentTarget
                          if (img.src !== member.fallbackAvatarUrl) {
                            img.src = member.fallbackAvatarUrl
                          }
                        }}
                      />
                      <span>{member.displayName}</span>
                    </Link>
                  )
                })}
              </div>
            </div>

            <div className="exd-hero-grid">
              <div className="exd-hero-copy">
                <div className="exd-status-row">
                  <span className="exd-pill exd-pill--live">
                    <span className="exd-live-dot" aria-hidden="true" />
                    {examiner.acceptingSubmissions ? 'Đang nhận bài chấm mới' : 'Chuyên gia Cố vấn Học thuật'}
                  </span>
                  <span className="exd-pill exd-pill--verified">
                    <ShieldCheck size={14} aria-hidden="true" /> Giám khảo IELTS Xác thực
                  </span>
                </div>

                <h1 id="exd-hero-title" className="exd-hero-title">
                  {examiner.displayName}
                </h1>
                <p className="exd-hero-headline">
                  {examiner.experienceLabel}
                </p>

                {examiner.bio ? (
                  <blockquote className="exd-hero-bio">
                    {examiner.bio}
                  </blockquote>
                ) : null}

                <div className="exd-stats-strip" role="list" aria-label="Chỉ số chuyên gia">
                  <div className="exd-stat-box" role="listitem">
                    <strong>{examiner.ieltsBand != null ? `IELTS ${examiner.ieltsBand.toFixed(1)}` : 'Chưa cập nhật'}</strong>
                    <span>Band điểm chứng nhận</span>
                  </div>
                  <div className="exd-stat-box" role="listitem">
                    <strong>{examiner.certificates.length} chứng chỉ</strong>
                    <span>Bằng cấp & Chứng nhận</span>
                  </div>
                  <div className="exd-stat-box" role="listitem">
                    <strong>Chưa có dữ liệu</strong>
                    <span>Bài luận đã chấm chữa</span>
                  </div>
                  <div className="exd-stat-box" role="listitem">
                    <strong>Chưa có dữ liệu</strong>
                    <span>Học viên đánh giá 5 sao</span>
                  </div>
                </div>

                <div className="exd-hero-actions">
                  <Link to="/practice-tests?skill=writing" className="exd-btn-primary">
                    Gửi bài Writing cho giảng viên <ArrowRight size={16} aria-hidden="true" />
                  </Link>
                  <Link to="/learn/placement" className="exd-btn-secondary">
                    <Compass size={16} aria-hidden="true" /> Test đầu vào 4 kỹ năng FREE
                  </Link>
                </div>
              </div>

              <div className="exd-hero-showcase">
                <div className="exd-portrait-stage">
                  <span className="exd-portrait-halo" aria-hidden="true" />
                  <span className="exd-portrait-ring" aria-hidden="true" />

                  {examiner.ieltsBand != null ? (
                    <div className="exd-floating-badge exd-floating-badge--band">
                      <span className="exd-floating-badge-icon" aria-hidden="true">
                        <Trophy size={18} />
                      </span>
                      <div>
                        <strong>{examiner.badgeLabel}</strong>
                        <small>Chứng nhận Quốc tế</small>
                      </div>
                    </div>
                  ) : null}

                  <div className="exd-portrait-img-wrap">
                    <img
                      key={examiner.id}
                      className="exd-portrait-img"
                      src={examiner.resolvedAvatarUrl}
                      data-fallback-src={examiner.fallbackAvatarUrl}
                      alt={`Chân dung giảng viên ${examiner.displayName}`}
                      width="460"
                      height="490"
                      decoding="async"
                      onError={(event) => {
                        const img = event.currentTarget
                        if (img.src !== examiner.fallbackAvatarUrl) {
                          img.src = examiner.fallbackAvatarUrl
                        }
                      }}
                    />
                  </div>

                  {topCert ? (
                    <div className="exd-floating-badge exd-floating-badge--cert">
                      <span className="exd-floating-badge-icon" aria-hidden="true">
                        <Award size={18} />
                      </span>
                      <div>
                        <strong>{topCert.name}</strong>
                        <small>{[topCert.issuer, topCert.year].filter(Boolean).join(' · ') || 'Chứng chỉ Quốc tế'}</small>
                      </div>
                    </div>
                  ) : null}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Section 2: Database Certificates & Academic Credentials */}
        <section className="exd-section" aria-labelledby="exd-certs-title">
          <div className="exd-shell">
            <header className="exd-section-header">
              <span className="exd-eyebrow">
                <GraduationCap size={15} aria-hidden="true" /> Hồ sơ Năng lực & Bằng cấp
              </span>
              <h2 id="exd-certs-title">
                CHỨNG CHỈ QUỐC TẾ &amp; <span>THÀNH TỰU HỌC THUẬT</span>
              </h2>
              <p>
                Toàn bộ thông tin band điểm và chứng chỉ chuyên môn của {examiner.displayName} được đối soát và lưu trữ trực tiếp trên hệ thống học thuật The IELTS Space.
              </p>
            </header>

            <div className="exd-cert-grid" role="list" aria-label="Danh sách chứng chỉ của giảng viên">
              {examiner.certificates.map((cert, index) => (
                <article
                  className="exd-cert-card"
                  key={`${cert.name}-${cert.year ?? index}`}
                  role="listitem"
                >
                  <div className="exd-cert-card-top">
                    <span className="exd-cert-icon" aria-hidden="true">
                      <Award size={22} />
                    </span>
                    {cert.year ? <span className="exd-cert-year">Năm {cert.year}</span> : null}
                  </div>
                  <h3>{cert.name}</h3>
                  <p className="exd-cert-issuer">
                    {cert.issuer || 'Tổ chức Khảo thí & Đào tạo Quốc tế'}
                  </p>
                  {cert.score ? (
                    <span className="exd-cert-score">
                      <Star size={14} aria-hidden="true" /> Kết quả: {cert.score}
                    </span>
                  ) : (
                    <span className="exd-cert-score">
                      <CheckCircle2 size={14} aria-hidden="true" /> Đã xác thực hồ sơ
                    </span>
                  )}
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* Section 3: 4-Step Deep Grading Methodology */}
        <section className="exd-section exd-section--soft" aria-labelledby="exd-method-title">
          <div className="exd-shell">
            <header className="exd-section-header">
              <span className="exd-eyebrow">
                <FileCheck2 size={15} aria-hidden="true" /> Quy trình Chấm chữa Chuyên sâu
              </span>
              <h2 id="exd-method-title">
                BẠN NHẬN ĐƯỢC GÌ KHI CHỌN <span>{examiner.displayName}?</span>
              </h2>
              <p>
                Không chỉ dừng ở con số tổng kết, mỗi bài Writing và Speaking gửi tới giảng viên đều được mổ xẻ chi tiết từng câu chữ để bạn tiến bộ ngay ở bài kế tiếp.
              </p>
            </header>

            <div className="exd-method-layout">
              <div className="exd-steps">
                {GRADING_STEPS.map((step) => (
                  <article className="exd-step-card" key={step.number}>
                    <span className="exd-step-num" aria-hidden="true">{step.number}</span>
                    <div>
                      <h3>{step.title}</h3>
                      <p>{step.description}</p>
                    </div>
                  </article>
                ))}
              </div>

              <aside className="exd-sample-card" aria-label="Mô phỏng phiếu chấm bài của giảng viên">
                <div className="exd-sample-head">
                  <div>
                    <strong>Phiếu Nhận Xét Chuyên Gia</strong>
                    <div style={{ fontSize: '.76rem', opacity: 0.8, marginTop: '.15rem' }}>
                      Ví dụ minh họa, không phải bài chấm thật
                    </div>
                  </div>
                  <span className="exd-sample-band">Overall 8.5 (ví dụ)</span>
                </div>

                <div className="exd-criteria-bars">
                  {SAMPLE_CRITERIA.map((criterion) => (
                    <div className="exd-criterion-row" key={criterion.name}>
                      <div className="exd-criterion-label">
                        <span>{criterion.name}</span>
                        <strong>{criterion.score}</strong>
                      </div>
                      <div className="exd-criterion-track" aria-hidden="true">
                        <div className="exd-criterion-fill" style={{ width: `${criterion.percent}%` }} />
                      </div>
                    </div>
                  ))}
                </div>

                <div className="exd-sample-quote">
                  <p style={{ margin: '0 0 .5rem', fontWeight: 800 }}>
                    <BookOpenCheck size={15} style={{ display: 'inline', verticalAlign: '-2px', marginRight: '.35rem' }} aria-hidden="true" />
                    Trích dẫn sửa bài trực tiếp (Inline Feedback):
                  </p>
                  <p style={{ margin: 0 }}>
                    “Luận điểm ở đoạn 2 rất sắc bén. Tuy nhiên cụm <mark>make a big impact on</mark> nên nâng cấp thành{' '}
                    <mark>exert a profound influence upon</mark> để đạt điểm Lexical Resource 8.0+.”
                  </p>
                </div>
              </aside>
            </div>
          </div>
        </section>

        {/* Section 4: Interactive Examiner Directory Switcher */}
        <section id="exd-directory" className="exd-section" aria-labelledby="exd-directory-title">
          <div className="exd-shell">
            <header className="exd-section-header">
              <span className="exd-eyebrow">
                <Users size={15} aria-hidden="true" /> Đội ngũ Chuyên gia IELTS Space
              </span>
              <h2 id="exd-directory-title">
                KHÁM PHÁ CÁC <span>GIẢNG VIÊN TRUYỀN CẢM HỨNG</span>
              </h2>
              <p>
                Chọn một giảng viên bất kỳ bên dưới để xem ngay hồ sơ học thuật, chứng chỉ quốc tế và phong cách chấm chữa.
              </p>
            </header>

            <div className="exd-directory-grid">
              {allExaminers.map((member) => {
                const isCurrent = member.id === examiner.id
                return (
                  <Link
                    key={member.id}
                    to={`/mentors/${member.id}`}
                    className={`exd-member-card${isCurrent ? ' is-current' : ''}`}
                    aria-current={isCurrent ? 'page' : undefined}
                  >
                    <div className="exd-member-top">
                      <img
                        className="exd-member-avatar"
                        src={member.resolvedAvatarUrl}
                        alt=""
                        loading="lazy"
                        decoding="async"
                        onError={(event) => {
                          const img = event.currentTarget
                          if (img.src !== member.fallbackAvatarUrl) {
                            img.src = member.fallbackAvatarUrl
                          }
                        }}
                      />
                      <div className="exd-member-meta">
                        <h3>{member.displayName}</h3>
                        <span className="exd-member-band">{member.badgeLabel}</span>
                      </div>
                    </div>
                    {member.bio ? <p className="exd-member-bio">{member.bio}</p> : null}
                    <span className="exd-member-cta">
                      {isCurrent ? 'Đang xem hồ sơ này' : 'Xem chi tiết hồ sơ'}
                      <ArrowRight size={15} aria-hidden="true" />
                    </span>
                  </Link>
                )
              })}
            </div>
          </div>
        </section>
    </ExaminerPageShell>
  )
}
