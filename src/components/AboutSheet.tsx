import React from 'react';
import { X } from 'lucide-react';

interface AboutSheetProps {
  open: boolean;
  onClose: () => void;
}

export const AboutSheet: React.FC<AboutSheetProps> = ({ open, onClose }) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center sm:items-center p-0 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="about-title"
    >
      <button
        type="button"
        aria-label="Close philosophy notes"
        onClick={onClose}
        className="fixed inset-0 bg-black/38 backdrop-blur-[2px] cursor-pointer"
      />
      <div className="relative z-10 max-h-[85vh] w-full overflow-y-auto rounded-t-3xl border border-[var(--hairline)] bg-[var(--bg-canvas)] px-7 py-7 text-[var(--ink-primary)] shadow-2xl sm:max-w-lg sm:rounded-3xl sm:px-9 sm:py-9 pb-safe">
        <div className="flex items-start justify-between gap-4">
          <h2 id="about-title" className="font-serif text-3xl font-normal tracking-tight">
            Why Cairn is quiet
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-[var(--ink-secondary)] transition-colors hover:bg-[var(--bg-surface)] hover:text-[var(--ink-primary)] cursor-pointer"
          >
            <X className="h-4 w-4 stroke-[1.5]" />
          </button>
        </div>

        <div className="mt-6 space-y-5 text-[15px] leading-[1.78] text-[var(--ink-secondary)]">
          <p className="first-letter:float-left first-letter:mr-2.5 first-letter:mt-1 first-letter:font-serif first-letter:text-5xl first-letter:leading-none first-letter:text-[var(--ink-primary)]">
            A cairn is simply a few stones balanced along a trail so another person walking in
            weather knows the path holds. This space keeps no streaks, awards no badges, and asks
            nothing of your attention beyond the next breath.
          </p>

          <p>
            Every sound is synthesized live inside your browser—a soft felt frame drum, wooden
            pentatonic chimes, cedar room warmth, wind, and rain—so Cairn opens instantaneously
            and continues working completely offline.
          </p>

          <p>
            During a session, the rhythmic pulse gradually eases downward toward a calmer resting
            cadence. Touch the light or the tree whenever you like to hear warm harmonic resonance
            and feel the quiet ripple settle back into stillness.
          </p>

          <hr className="border-[var(--hairline)]" />

          <dl className="space-y-2.5 text-xs text-[var(--ink-muted)]">
            <div className="flex items-baseline justify-between gap-4">
              <dt>Privacy</dt>
              <dd className="text-right text-[var(--ink-secondary)]">
                Zero accounts, zero analytics, stored locally
              </dd>
            </div>
            <div className="flex items-baseline justify-between gap-4">
              <dt>Audio engine</dt>
              <dd className="text-right text-[var(--ink-secondary)]">
                Real-time Web Audio synthesis
              </dd>
            </div>
            <div className="flex items-baseline justify-between gap-4">
              <dt>Shared presence</dt>
              <dd className="text-right text-[var(--ink-secondary)]">
                Universal 6 breaths/min outer horizon pulse
              </dd>
            </div>
          </dl>
        </div>
      </div>
    </div>
  );
};
