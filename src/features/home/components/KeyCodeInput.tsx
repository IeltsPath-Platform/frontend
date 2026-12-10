import { useState, type Ref } from 'react'
import { cn } from '@/lib/utils'
import { KEY_LENGTH } from './keyCode'

/**
 * One box for each character of an activation key. A single invisible input lies over the boxes, so typing,
 * pasting, deleting and screen readers behave as they do in any text field.
 */
export function KeyCodeInput({ id, value, onChange, disabled, invalid, describedBy, ref }: {
  id: string
  /** The characters after `IP-`, without dashes. */
  value: string
  onChange: (raw: string) => void
  disabled?: boolean
  invalid?: boolean
  describedBy?: string
  ref?: Ref<HTMLInputElement>
}) {
  const [focused, setFocused] = useState(false)
  const active = Math.min(value.length, KEY_LENGTH - 1)

  return (
    <div className={cn('relative flex items-center gap-1 sm:gap-1.5', disabled && 'opacity-50')}>
      <span aria-hidden="true" className="font-mono text-sm font-bold text-muted-foreground">IP</span>
      {[0, 4, 8].map((start) => (
        <div key={start} aria-hidden="true" className="flex min-w-0 flex-1 items-center gap-0.5 sm:gap-1">
          <span className="font-bold text-muted-foreground">-</span>
          {[start, start + 1, start + 2, start + 3].map((index) => (
            <span key={index} data-testid="key-box" className={cn(
              'grid h-12 min-w-0 flex-1 place-items-center rounded-lg border-2 bg-background font-mono text-lg font-bold transition-colors',
              value[index] ? 'border-primary/50' : 'border-input',
              focused && index === active && 'border-primary ring-2 ring-primary/30',
              invalid && 'border-destructive',
            )}>{value[index] ?? ''}</span>
          ))}
        </div>
      ))}
      <input ref={ref} id={id} name={id} value={value} disabled={disabled}
        aria-invalid={invalid} aria-describedby={describedBy}
        className="absolute inset-0 h-full w-full cursor-text text-base opacity-0 disabled:cursor-default"
        autoComplete="off" autoCapitalize="characters" spellCheck={false}
        onChange={(event) => onChange(event.target.value)}
        onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
        onSelect={(event) => {
          // The boxes fill from left to right, so the caret stays after the last character; a selection is left alone.
          const input = event.currentTarget
          if (input.selectionStart === input.selectionEnd) input.setSelectionRange(input.value.length, input.value.length)
        }} />
    </div>
  )
}
