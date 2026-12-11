import { ERROR_CATEGORY_LABEL } from '../../error-types/lib/errorTypeLabels'
import { ERROR_CATEGORIES, type ErrorType } from '../../error-types/types'

/** Chooses what a learner got wrong by picking this option, from the codes in use, grouped as on the error-code page. */
export function ErrorCodeSelect({ label, value, types, onChange }: {
  label: string; value: string; types: readonly ErrorType[]; onChange: (code: string) => void
}) {
  const known = types.some((type) => type.code === value)
  return <label className="adm-field"><span>{label}</span>
    <select className="adm-select" onChange={(event) => onChange(event.target.value)} value={value}>
      <option value="">Không gắn</option>
      {/* A code that is no longer in use stays visible, so saving the question does not silently drop it. */}
      {value && !known ? <option value={value}>{value}</option> : null}
      {ERROR_CATEGORIES.map((category) => {
        const group = types.filter((type) => type.category === category)
        return group.length ? <optgroup key={category} label={ERROR_CATEGORY_LABEL[category]}>
          {group.map((type) => <option key={type.code} value={type.code}>{type.code} · {type.name}</option>)}
        </optgroup> : null
      })}
    </select>
  </label>
}
