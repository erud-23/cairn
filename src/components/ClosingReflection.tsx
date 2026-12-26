import React, { useState } from 'react';
import type { ReflectionEntry, SessionSummary } from '../types';

interface ClosingReflectionProps {
  reflection: ReflectionEntry;
  summary: SessionSummary;
  onReturn: () => void;
  onBeginAgain: () => void;
  savedNote: string;
  onSaveNote: (text: string) => void;
}

function formatElapsed(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  if (mins === 0) return `${secs} seconds`;
  if (secs === 0) return `${mins} ${mins === 1 ? 'minute' : 'minutes'}`;
  return `${mins}m ${secs}s`;
}

export const ClosingReflection: React.FC<ClosingReflectionProps> = ({
  reflection,
  summary,
  onReturn,
  onBeginAgain,
  savedNote,
  onSaveNote,
}) => {
  const [noteOpen, setNoteOpen] = useState(savedNote.length > 0);

  return (
    <section
      aria-label="Closing reflection"
      className="relative z-20 mx-auto flex h-full w-full max-w-2xl flex-col items-center justify-center px-6 text-center animate-gentle-in"
    >
      <p className="text-xs tracking-wide text-[var(--ink-muted)] tabular-nums">
        {formatElapsed(summary.elapsedSeconds)}
        <span aria-hidden="true"> · </span>
        {summary.startBpm} to {summary.endBpm} bpm
        {summary.breathCycles > 0 ? (
          <>
            <span aria-hidden="true"> · </span>
            {summary.breathCycles} {summary.breathCycles === 1 ? 'breath' : 'breaths'}
          </>
        ) : null}
      </p>

      <blockquote className="mt-7 font-serif text-[clamp(1.75rem,4vw,2.65rem)] font-light leading-[1.32] text-[var(--ink-primary)] [text-wrap:balance]">
        “{reflection.quote}”
      </blockquote>

      <p className="mt-4 text-xs tracking-wide text-[var(--ink-muted)]">
        {reflection.attribution}
      </p>

      <hr className="my-7 w-14 border-[var(--hairline-strong)]" />

      <p className="max-w-md text-sm leading-relaxed text-[var(--ink-secondary)]">
        {reflection.prompt}
      </p>

      {noteOpen ? (
        <div className="mt-6 w-full max-w-md">
          <label htmlFor="gratitude-note" className="sr-only">
            Private reflection note
          </label>
          <textarea
            id="gratitude-note"
            rows={2}
            value={savedNote}
            onChange={(e) => onSaveNote(e.target.value)}
            placeholder="Optional private note — stays only on this device…"
            className="w-full resize-none rounded-2xl border border-[var(--hairline-strong)] bg-[var(--bg-elevated)] px-4 py-3 text-center text-sm leading-relaxed text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] backdrop-blur-md focus-visible:outline focus-visible:outline-1 focus-visible:outline-[var(--accent-sand)]"
          />
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setNoteOpen(true)}
          className="mt-5 min-h-[40px] text-xs text-[var(--ink-muted)] underline underline-offset-4 transition-colors hover:text-[var(--ink-primary)] cursor-pointer"
        >
          Keep a quiet note on this device
        </button>
      )}

      <div className="mt-9 flex flex-wrap items-center justify-center gap-4">
        <button
          type="button"
          onClick={onBeginAgain}
          className="inline-flex min-h-[48px] items-center justify-center rounded-full bg-[var(--ink-primary)] px-7 text-sm font-medium text-[var(--bg-canvas)] transition-opacity hover:opacity-90 active:scale-[0.98] whitespace-nowrap shrink-0 cursor-pointer"
        >
          Sit again
        </button>
        <button
          type="button"
          onClick={onReturn}
          className="inline-flex min-h-[48px] items-center justify-center rounded-full border border-[var(--hairline-strong)] bg-[var(--bg-elevated)] px-6 text-sm text-[var(--ink-primary)] backdrop-blur-sm transition-colors hover:bg-[var(--bg-surface)] whitespace-nowrap shrink-0 cursor-pointer"
        >
          Return to stillness
        </button>
      </div>
    </section>
  );
};
