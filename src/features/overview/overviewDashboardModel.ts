import type { LearnerReportSummary, OverviewTestResult } from './api/overviewApi'
import { BAND_SKILLS, type BandSummary, type SkillBandRow } from './overviewViewModel'

export interface DashboardBand extends BandSummary {
  source: 'test' | 'estimate' | 'placement' | 'self-report' | 'empty'
  sourceLabel: string
  skills: SkillBandRow[]
  changeLabel: string | null
  history: OverviewTestResult[]
}

const validBand =(value: number | null | undefined): value is number => value != null && Number.isFinite(value) && value >= 0 && value <= 9

/**
 * The current band comes from the learner's own study, never from practice or mock test results:
 * the mastery estimate, else the placement band, else the self-reported band.
 */
export function dashboardBand(report: LearnerReportSummary | null, selfReported: number | null | undefined): DashboardBand {
  const estimate = report?.estimatedBand?.value
  const placement = report?.placementBand
  const source = validBand(estimate) ? 'estimate' : validBand(placement) ? 'placement' : validBand(selfReported) ? 'self-report' : 'empty'
  const current = source === 'estimate' ? estimate! : source === 'placement' ? placement! : source === 'self-report' ? selfReported! : null
  // An estimate equal to the placement band means no skill has moved past the placement yet; it is not a new measurement.
  const unchanged = source === 'estimate' && validBand(placement) && Number(estimate) === Number(placement)
  const labels = {
    estimate: unchanged ? 'Chưa tiến triển so với bài đầu vào' : 'Ước tính từ quá trình học',
    placement: 'Bài kiểm tra đầu vào', 'self-report': 'Tự khai trong hồ sơ', empty: 'Chưa có dữ liệu band',
  }
  const skills = BAND_SKILLS.map((skill) => {
    const value = source === 'estimate' ? report?.skills.find((row) => row.skill === skill)?.band : null
    const band = validBand(value) ? value : null
    return { skill, band, percent: band === null ? 0 : (band / 9) * 100 }
  })
  return {
    current, currentIsEstimate: source === 'estimate', target: report?.target?.targetBand ?? null, examDate: report?.target?.examDate ?? null,
    source, sourceLabel: labels[source], skills, changeLabel: null, history: [],
  }
}
