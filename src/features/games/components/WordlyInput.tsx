import { useState } from 'react'

type WordlyInputProps = {
  draft: string
  /** Changes with every row, so text left in a composition never reaches the next one. */
  draftKey: string
  columns: number
  describedBy?: string
  onType: (text: string) => void
  onSubmit: () => void
}

/**
 * An invisible text field over the board: tapping the board opens the device keyboard, and screen readers get a field
 * to type in. It stays enabled while a guess is being sent, because phones close their keyboard when it is disabled.
 */
export function WordlyInput({
  draft,
  draftKey,
  columns,
  describedBy,
  onType,
  onSubmit,
}: WordlyInputProps) {
  // While an input method composes, the field keeps the raw text: rewriting it would break the composition.
  const [raw, setRaw] = useState<{ key: string; text: string } | null>(null)
  return (
    <form
      className="wordly-input"
      onSubmit={(event) => {
        event.preventDefault()
        setRaw(null)
        onSubmit()
      }}
    >
      <input
        type="text"
        aria-label={`Nhập từ gồm ${columns} chữ cái`}
        aria-describedby={describedBy}
        autoCapitalize="characters"
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        enterKeyHint="send"
        value={raw?.key === draftKey ? raw.text : draft}
        onChange={(event) => {
          const text = event.target.value
          const composing = (event.nativeEvent as InputEvent).isComposing
          setRaw(composing ? { key: draftKey, text } : null)
          onType(text)
        }}
        onCompositionEnd={() => setRaw(null)}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && event.repeat) event.preventDefault()
        }}
      />
    </form>
  )
}
