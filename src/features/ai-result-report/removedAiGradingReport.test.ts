// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { ADMIN_MENU, menuFor } from '@/features/admin/adminMenu'

/** Every source file of the app but the tests, as text: what is left of the old report is looked for in it. */
const sources = import.meta.glob(['/src/**/*.{ts,tsx}', '!/src/**/*.test.{ts,tsx}'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>

/** What the old "Báo cáo chấm AI" feature was called in code, in its address and in its menu. */
const OLD_NAMES = ['ai-grading-report', 'AiGradingReport', 'aiGradingReport', 'ReportAiGrading', 'Báo cáo chấm AI']

describe('the old "Báo cáo chấm AI" feature', () => {
  it('has no file, folder or page left', () => {
    const files = Object.keys(import.meta.glob('/src/features/**/*', { query: '?url', import: 'default' }))
    expect(files.filter((path) => /ai-grading-report/i.test(path) || /AiGradingReport/.test(path) || /ReportAiGrading/.test(path))).toEqual([])
    expect(Object.keys(sources).length).toBeGreaterThan(100)
  })

  it('is named by no source file: no route, no import, no button text', () => {
    const found = Object.entries(sources).flatMap(([path, text]) => OLD_NAMES.filter((name) => text.includes(name)).map((name) => `${path}: ${name}`))
    expect(found).toEqual([])
  })

  it('has no menu entry, for the examiner or anyone else', () => {
    expect(ADMIN_MENU.filter((item) => /ai-grading/.test(item.path) || item.label === 'Báo cáo chấm AI')).toEqual([])
    for (const role of ['EXAMINER', 'ADMIN', 'CONTENT_AUTHOR', 'SALES_STAFF']) {
      expect(menuFor([role]).map((item) => item.label)).not.toContain('Báo cáo chấm AI')
    }
  })

  it('is replaced for the examiner by the queue of reports of an AI result, "Việc cần làm"', () => {
    const entry = menuFor(['EXAMINER']).find((item) => item.path === '/examiner/work-items')
    expect(entry?.label).toBe('Việc cần làm')
  })
})
