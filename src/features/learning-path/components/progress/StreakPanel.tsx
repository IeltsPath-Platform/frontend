import { Loader2, Snowflake } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { StreakStatus } from '~types/learningPath'
import { STREAK_MILESTONES, TIER_NAMES, type BadgeTier } from '@/features/community/lib/badgeTiers'
import { useBuyStreakFreeze } from '../../lib/useBuyStreakFreeze'
import { StreakFlame } from './StreakFlame'

/**
 * The streak, and a way to buy a freeze that keeps it through one missed day. {@code flameTier} is the tier of the
 * longest streak badge held: the flame keeps that look even after a streak breaks.
 */
export function StreakPanel({ streak, onChanged, compact = false, flameTier = 0 }: { streak: StreakStatus; onChanged: () => void; compact?: boolean; flameTier?: 0 | BadgeTier }) {
  const { buy: buyFreeze, buying, error } = useBuyStreakFreeze(onChanged)
  const lost = streak.currentDays === 0 && streak.lostStreakDays > 0
  const next = STREAK_MILESTONES.find((days) => days > streak.currentDays)

  return (
    <div className="lp-streak">
      <p className="lp-streak__days">
        <StreakFlame tier={flameTier} lit={streak.currentDays > 0} />
        <b>{streak.currentDays}</b> ngày liên tiếp
        <span className="lp-streak__best">Dài nhất: {streak.longestDays} ngày</span>
      </p>
      <p className={`lp-streak__rank is-flame-${flameTier}`}>{flameTier === 0 ? 'Ngọn lửa khởi đầu' : `Ngọn lửa ${TIER_NAMES[flameTier]}`}</p>
      <p className="lp-streak__next">{next ? <>Còn <b>{next - streak.currentDays}</b> ngày tới mốc chuỗi {next} ngày.</> : 'Bạn đã vượt mọi mốc chuỗi.'}</p>
      <p className="lp-hint" role="status">
        {lost
          ? `Chuỗi ${streak.lostStreakDays} ngày đã đứt. Làm một câu để bắt đầu chuỗi mới.`
          : streak.activeToday
            ? 'Hôm nay bạn đã học.'
            : 'Hôm nay bạn chưa làm câu nào.'}
      </p>

      {streak.freezeAvailable ? (
        <p className="lp-streak__freeze">
          <Snowflake aria-hidden="true" size={16} />
          Bạn có một lượt đóng băng: nó tự bảo vệ chuỗi qua một ngày bạn bỏ lỡ.
        </p>
      ) : (
        <div className="lp-streak__buy">
          <Button
            className="lp-btn"
            disabled={buying || streak.currentDays === 0}
            onClick={() => void buyFreeze()}
            type="button"
            variant="outline"
          >
            {buying ? <Loader2 aria-hidden="true" className="lp-spin" size={16} /> : <Snowflake aria-hidden="true" size={16} />}
            Mua đóng băng · {streak.nextFreezeCost} điểm
          </Button>
          {streak.currentDays === 0 ? <span className="lp-hint">Cần có chuỗi đang chạy mới mua được.</span> : null}
        </div>
      )}
      {error ? <p className="lp-error" role="alert">{error}</p> : null}

      {compact ? <details className="achievement-streak-rules"><summary>Cách giữ chuỗi & phần thưởng</summary><p className="lp-hint">Mỗi 7 ngày liên tiếp được +100 XP và +10 điểm; đạt 30 ngày được thêm +500 XP. Đóng băng liên tiếp giá tăng dần (10, 20, 30… điểm), tối đa 5 ngày liên tiếp.</p></details> : <p className="lp-hint">
        Mỗi 7 ngày liên tiếp được +100 XP và +10 điểm; đạt 30 ngày được thêm +500 XP. Đóng băng liên tiếp giá tăng dần
        (10, 20, 30… điểm), tối đa 5 ngày liên tiếp.
      </p>}
    </div>
  )
}
