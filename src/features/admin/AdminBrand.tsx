import { Link, useLocation } from 'react-router-dom'
import brandLogo from '@/assets/brand-logo-white.webp'

/** The logo at the top of the sidebar: it leads home to the workspace the person is in and names that workspace. */
export function AdminBrand() {
  const { pathname } = useLocation()
  const isAuthorArea = pathname === '/content-author' || pathname.startsWith('/content-author/')
  const isExaminerArea = pathname === '/examiner' || pathname.startsWith('/examiner/')
  const home = isAuthorArea ? '/content-author' : isExaminerArea ? '/examiner' : '/admin'
  const homeLabel = isAuthorArea ? 'Trang chủ biên soạn nội dung' : isExaminerArea ? 'Trang chủ giám khảo' : 'Trang chủ quản trị'
  return (
    <Link aria-label={homeLabel} className="adm-brand" to={home}>
      <img alt="The English Space" className="adm-brand__logo" height={74} src={brandLogo} width={175} />
      <span className="adm-brand__label">{isAuthorArea ? 'BIÊN SOẠN' : isExaminerArea ? 'CHẤM BÀI' : 'QUẢN TRỊ'}</span>
    </Link>
  )
}
