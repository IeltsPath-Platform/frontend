import { describe, expect, it } from 'vitest'
import type { LearnerReportSummary } from './api/overviewApi'
import { dashboardBand } from './overviewDashboardModel'

const report = (overrides: Partial<LearnerReportSummary> = {}): LearnerReportSummary => ({ skills: [], estimatedBand: null, target: null, ...overrides })

describe('dashboardBand', () => {
  it('uses the mastery estimate and its own skill bands before placement and self report', () => {
    const model = dashboardBand(report({ estimatedBand: { value: 6, estimated: true }, placementBand: 5, skills: [{ skill: 'READING', band: 6.5, mastery: .9, tierCounts: {}, kpCount: 5 }] }), 4)
    expect(model).toMatchObject({ current: 6, source: 'estimate', currentIsEstimate: true, changeLabel: null, history: [] })
    expect(model.skills[1]).toMatchObject({ skill: 'READING', band: 6.5 })
    expect(model.skills[1].percent).toBeCloseTo(6.5 / 9 * 100)
  })

  it('says the learner has not moved past the placement when the estimate equals it', () => {
    expect(dashboardBand(report({ estimatedBand: { value: 1.5, estimated: true }, placementBand: 1.5 }), null))
      .toMatchObject({ current: 1.5, source: 'estimate', sourceLabel: 'Chưa tiến triển so với bài đầu vào' })
    expect(dashboardBand(report({ estimatedBand: { value: 2, estimated: true }, placementBand: 1.5 }), null).sourceLabel)
      .toBe('Ước tính từ quá trình học')
  })

  it('shows no skill bands when the band is not an estimate', () => {
    const model = dashboardBand(report({ placementBand: 5 }), 4.5)
    expect(model).toMatchObject({ current: 5, source: 'placement' })
    expect(model.skills.every((row) => row.band === null && row.percent === 0)).toBe(true)
  })

  it('falls back to placement, self report, then an explicit empty state', () => {
    expect(dashboardBand(report({ placementBand: 5 }), 4)).toMatchObject({ current: 5, source: 'placement' })
    expect(dashboardBand(null, 4)).toMatchObject({ current: 4, source: 'self-report' })
    expect(dashboardBand(null, null)).toMatchObject({ current: null, source: 'empty', history: [] })
  })
})
