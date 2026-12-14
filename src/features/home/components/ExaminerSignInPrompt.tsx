import { LogIn } from 'lucide-react'
import { Link, useLocation } from 'react-router-dom'
import { StatusArt } from '@/components/StatusArt'
import { Button } from '@/components/ui/button'

/** Shown to guests in place of examiner data: the pages are open, the examiners are listed for signed-in accounts only. */
export function ExaminerSignInPrompt() {
  const location = useLocation()
  return (
    <StatusArt
      kind="locked"
      message="Đăng nhập để xem danh sách chuyên gia, band điểm và chứng chỉ của từng người."
      title="Đăng nhập để xem chuyên gia"
    >
      <Button asChild className="home-orange-cta">
        <Link state={{ from: location }} to="/login">
          <LogIn aria-hidden="true" size={15} /> Đăng nhập
        </Link>
      </Button>
    </StatusArt>
  )
}
