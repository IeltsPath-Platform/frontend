import { examQuarterLabel, examQuarterOptions } from '@/features/mock-exam/examQuarter'

/** The quarter a mock test belongs to; learners filter the mock tests by it. */
export function ExamQuarterSelect({ value, disabled, onChange }: { value: string; disabled?: boolean; onChange: (quarter: string) => void }) {
  const options = examQuarterOptions()
  return (
    <label className="adm-field"><span>Quý ra đề</span>
      <select className="adm-select" disabled={disabled} value={value} onChange={(event) => onChange(event.target.value)}>
        <option value="">Chưa gắn quý</option>
        {value && !options.includes(value) ? <option value={value}>{examQuarterLabel(value)}</option> : null}
        {options.map((quarter) => <option key={quarter} value={quarter}>{examQuarterLabel(quarter)}</option>)}
      </select>
    </label>
  )
}