import { categoryLabel, formatAt } from './speakingNotes'
import type { SpeakingNote } from './speakingNotes'
import './note-track.css'

/**
 * The line under a player with a dot at the moment of each note, in the colour of its category. Pressing a dot moves the
 * player to that moment. {@code durationMs} is how long the recording is; a note past the end sits at the end.
 */
export function NoteTrack({ durationMs, notes, onSeek }: { durationMs: number; notes: readonly SpeakingNote[]; onSeek: (atMs: number) => void }) {
  if (notes.length === 0) return null
  const total = Math.max(durationMs, ...notes.map((note) => note.atMs), 1)
  return (
    <div className="nt-track" role="group" aria-label="Các ghi chú trên bản ghi">
      <i className="nt-track__line" aria-hidden="true" />
      {notes.map((note, index) => (
        <button
          aria-label={`${categoryLabel(note.category)} lúc ${formatAt(note.atMs)}: ${note.note}`}
          className={`nt-dot nt-dot--${note.category.toLowerCase()}`}
          key={`${note.atMs}-${index}`}
          onClick={() => onSeek(note.atMs)}
          style={{ left: `${Math.min(100, (note.atMs / total) * 100)}%` }}
          title={`${formatAt(note.atMs)} · ${categoryLabel(note.category)}`}
          type="button" />
      ))}
    </div>
  )
}
