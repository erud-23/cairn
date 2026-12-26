import React, { useRef, useState } from 'react';
import { Moon, Play, Sun, Trash2, Upload, X } from 'lucide-react';
import {
  BREATH_PATTERNS,
  ENTRAINMENT_CURVES,
  type CustomAudioMeta,
  type CustomAudioMode,
  type SanctuaryPreferences,
  type SoundMix,
  type ThemeMode,
  type VisualMode,
} from '../types';
import { PWAInstallButton } from './PWAInstallButton';

interface SoundSheetProps {
  open: boolean;
  onClose: () => void;
  preferences: SanctuaryPreferences;
  onUpdatePreferences: (patch: Partial<SanctuaryPreferences>) => void;
  onUpdateMix: (key: keyof SoundMix, value: number) => void;
  customAudioMeta: CustomAudioMeta | null;
  onUploadCustomAudio: (file: File) => Promise<void>;
  onPreviewCustomAudio: () => void;
  onRemoveCustomAudio: () => void;
}

function formatDuration(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

export const SoundSheet: React.FC<SoundSheetProps> = ({
  open,
  onClose,
  preferences,
  onUpdatePreferences,
  onUpdateMix,
  customAudioMeta,
  onUploadCustomAudio,
  onPreviewCustomAudio,
  onRemoveCustomAudio,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isLoadingFile, setIsLoadingFile] = useState(false);

  if (!open) return null;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError(null);
    setIsLoadingFile(true);
    try {
      await onUploadCustomAudio(file);
    } catch {
      setUploadError('Could not decode that audio file. Please try WAV, MP3, or M4A.');
    } finally {
      setIsLoadingFile(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const setVisual = (visualMode: VisualMode) => onUpdatePreferences({ visualMode });
  const setTheme = (themeMode: ThemeMode) => onUpdatePreferences({ themeMode });
  const setCustomMode = (customAudioMode: CustomAudioMode) =>
    onUpdatePreferences({ customAudioMode });

  const mixRows: Array<{ key: keyof SoundMix; label: string; hint: string }> = [
    { key: 'drum', label: 'Felt frame drum', hint: 'Warm pulse' },
    { key: 'chimes', label: 'Wooden chimes', hint: 'Breath & touch' },
    { key: 'wind', label: 'Forest wind', hint: 'Cedar canopy' },
    { key: 'rain', label: 'Soft rain', hint: 'Gentle hush' },
    { key: 'drone', label: 'Earth drone', hint: 'Low fifth' },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center sm:items-stretch sm:justify-end"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sound-sheet-title"
    >
      {/* Calm backdrop */}
      <button
        type="button"
        aria-label="Close sound and rhythm panel"
        onClick={onClose}
        className="fixed inset-0 bg-black/35 backdrop-blur-[2px] transition-opacity cursor-pointer"
      />

      {/* Bottom sheet on mobile, serene side drawer on desktop */}
      <div className="relative z-10 flex max-h-[88vh] w-full flex-col rounded-t-3xl border-t border-[var(--hairline)] bg-[var(--bg-canvas)] text-[var(--ink-primary)] shadow-2xl sm:h-full sm:max-h-full sm:max-w-[420px] sm:rounded-none sm:border-t-0 sm:border-l">
        {/* Mobile grab handle */}
        <div className="mx-auto mt-3 h-1 w-10 rounded-full bg-[var(--hairline-strong)] sm:hidden" />

        {/* Header */}
        <div className="flex items-center justify-between border-b border-[var(--hairline)] px-6 py-4">
          <h2 id="sound-sheet-title" className="font-serif text-2xl font-normal tracking-tight">
            Sound &amp; Presence
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close panel"
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-[var(--ink-secondary)] transition-colors hover:bg-[var(--bg-surface)] hover:text-[var(--ink-primary)] focus-visible:outline focus-visible:outline-1 focus-visible:outline-[var(--accent-sand)] cursor-pointer"
          >
            <X className="h-4 w-4 stroke-[1.5]" />
          </button>
        </div>

        {/* Scrollable quiet body */}
        <div className="flex-1 overflow-y-auto px-6 py-6 space-y-8 pb-safe">
          {/* Centerpiece & Appearance */}
          <section className="space-y-5">
            <div>
              <p className="text-xs text-[var(--ink-muted)] mb-2.5">Visual focus</p>
              <div className="grid grid-cols-2 gap-1 rounded-xl bg-[var(--bg-surface)] p-1">
                {(['orb', 'tree'] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setVisual(mode)}
                    className={`min-h-[44px] rounded-lg px-3 text-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      preferences.visualMode === mode
                        ? 'bg-[var(--bg-canvas)] text-[var(--ink-primary)] shadow-sm'
                        : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                    }`}
                  >
                    {mode === 'orb' ? 'Breathing orb' : 'Wind-swayed tree'}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <p className="text-xs text-[var(--ink-muted)] mb-2.5">Light</p>
              <div className="grid grid-cols-2 gap-1 rounded-xl bg-[var(--bg-surface)] p-1">
                <button
                  type="button"
                  onClick={() => setTheme('dusk')}
                  className={`flex min-h-[44px] items-center justify-center gap-2 rounded-lg px-3 text-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    preferences.themeMode === 'dusk'
                      ? 'bg-[var(--bg-canvas)] text-[var(--ink-primary)] shadow-sm'
                      : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  <Moon className="h-3.5 w-3.5 stroke-[1.5]" aria-hidden="true" />
                  <span>Dusk</span>
                </button>
                <button
                  type="button"
                  onClick={() => setTheme('dawn')}
                  className={`flex min-h-[44px] items-center justify-center gap-2 rounded-lg px-3 text-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    preferences.themeMode === 'dawn'
                      ? 'bg-[var(--bg-canvas)] text-[var(--ink-primary)] shadow-sm'
                      : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  <Sun className="h-3.5 w-3.5 stroke-[1.5]" aria-hidden="true" />
                  <span>Dawn</span>
                </button>
              </div>
            </div>
          </section>

          <hr className="border-[var(--hairline)]" />

          {/* Breath & Heart-rate entrainment */}
          <section className="space-y-5">
            <div>
              <p className="text-xs text-[var(--ink-muted)] mb-2.5">Breath rhythm</p>
              <div className="divide-y divide-[var(--hairline)] border-y border-[var(--hairline)]">
                {BREATH_PATTERNS.map((pattern) => {
                  const selected = preferences.breathPatternId === pattern.id;
                  return (
                    <button
                      key={pattern.id}
                      type="button"
                      onClick={() => onUpdatePreferences({ breathPatternId: pattern.id })}
                      className="flex min-h-[52px] w-full items-center justify-between py-2 text-left transition-opacity hover:opacity-100 cursor-pointer"
                    >
                      <span
                        className={`text-sm ${
                          selected
                            ? 'font-medium text-[var(--ink-primary)]'
                            : 'font-normal text-[var(--ink-secondary)]'
                        }`}
                      >
                        {pattern.label}
                      </span>
                      <span className="text-xs text-[var(--ink-muted)] tabular-nums">
                        {pattern.description}
                        {selected ? ' · active' : ''}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <p className="text-xs text-[var(--ink-muted)] mb-2.5">Heartbeat pulse cadence</p>
              <div className="divide-y divide-[var(--hairline)] border-y border-[var(--hairline)]">
                {ENTRAINMENT_CURVES.map((curve) => {
                  const selected = preferences.entrainmentId === curve.id;
                  return (
                    <button
                      key={curve.id}
                      type="button"
                      onClick={() => onUpdatePreferences({ entrainmentId: curve.id })}
                      className="flex min-h-[52px] w-full items-center justify-between py-2 text-left transition-opacity cursor-pointer"
                    >
                      <span
                        className={`text-sm ${
                          selected
                            ? 'font-medium text-[var(--ink-primary)]'
                            : 'font-normal text-[var(--ink-secondary)]'
                        }`}
                      >
                        {curve.label}
                      </span>
                      <span className="text-xs text-[var(--ink-muted)] tabular-nums">
                        {curve.description}
                        {selected ? ' · active' : ''}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          <hr className="border-[var(--hairline)]" />

          {/* Acoustic Soundscape Mix */}
          <section className="space-y-3">
            <div className="flex items-baseline justify-between">
              <p className="text-xs text-[var(--ink-muted)]">Acoustic layers</p>
              <span className="text-xs text-[var(--ink-muted)] tabular-nums">
                Master {Math.round(preferences.soundMix.master * 100)}%
              </span>
            </div>

            <div className="pb-2">
              <label htmlFor="mix-master" className="sr-only">
                Master volume
              </label>
              <input
                id="mix-master"
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={preferences.soundMix.master}
                onChange={(e) => onUpdateMix('master', parseFloat(e.target.value))}
                className="cairn-slider"
              />
            </div>

            <div className="space-y-2.5 pt-1">
              {mixRows.map((row) => (
                <div key={row.key}>
                  <div className="flex items-baseline justify-between">
                    <label
                      htmlFor={`mix-${row.key}`}
                      className="text-sm text-[var(--ink-primary)]"
                    >
                      {row.label}
                    </label>
                    <span className="text-xs text-[var(--ink-muted)] tabular-nums">
                      {row.hint} · {Math.round(preferences.soundMix[row.key] * 100)}%
                    </span>
                  </div>
                  <input
                    id={`mix-${row.key}`}
                    type="range"
                    min={0}
                    max={1}
                    step={0.01}
                    value={preferences.soundMix[row.key]}
                    onChange={(e) => onUpdateMix(row.key, parseFloat(e.target.value))}
                    className="cairn-slider"
                  />
                </div>
              ))}
            </div>
          </section>

          <hr className="border-[var(--hairline)]" />

          {/* Custom Drum Recording Upload */}
          <section className="space-y-4">
            <div>
              <p className="text-xs text-[var(--ink-muted)]">Your own drum recording</p>
              <p className="mt-1 text-xs leading-relaxed text-[var(--ink-secondary)]">
                Bring a personal recording from disk. Stored privately in this browser for offline sessions.
              </p>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept="audio/*"
              onChange={handleFileChange}
              className="hidden"
            />

            {!customAudioMeta ? (
              <button
                type="button"
                disabled={isLoadingFile}
                onClick={() => fileInputRef.current?.click()}
                className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border border-dashed border-[var(--hairline-strong)] px-4 text-sm text-[var(--ink-secondary)] transition-colors hover:border-[var(--ink-primary)] hover:text-[var(--ink-primary)] cursor-pointer disabled:opacity-50"
              >
                <Upload className="h-4 w-4 stroke-[1.5]" aria-hidden="true" />
                <span>{isLoadingFile ? 'Loading audio…' : 'Upload drum audio'}</span>
              </button>
            ) : (
              <div className="space-y-4 rounded-2xl border border-[var(--hairline)] bg-[var(--bg-surface)] p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-[var(--ink-primary)]">
                      {customAudioMeta.fileName}
                    </p>
                    <p className="mt-0.5 text-xs text-[var(--ink-muted)] tabular-nums">
                      {customAudioMeta.duration > 0
                        ? `${formatDuration(customAudioMeta.duration)} · Saved offline`
                        : 'Saved offline'}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={onPreviewCustomAudio}
                      aria-label="Preview uploaded recording"
                      className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-full text-[var(--ink-secondary)] transition-colors hover:bg-[var(--bg-canvas)] hover:text-[var(--ink-primary)] cursor-pointer"
                    >
                      <Play className="h-4 w-4 stroke-[1.5]" />
                    </button>
                    <button
                      type="button"
                      onClick={onRemoveCustomAudio}
                      aria-label="Remove uploaded recording"
                      className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-full text-[var(--ink-secondary)] transition-colors hover:bg-[var(--bg-canvas)] hover:text-[var(--ink-primary)] cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4 stroke-[1.5]" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-1 rounded-xl bg-[var(--bg-canvas)] p-1">
                  <button
                    type="button"
                    onClick={() => setCustomMode('hit')}
                    className={`min-h-[40px] rounded-lg px-2 text-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      preferences.customAudioMode === 'hit'
                        ? 'bg-[var(--bg-surface)] text-[var(--ink-primary)] font-medium'
                        : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                    }`}
                  >
                    Pulse hit
                  </button>
                  <button
                    type="button"
                    onClick={() => setCustomMode('loop')}
                    className={`min-h-[40px] rounded-lg px-2 text-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      preferences.customAudioMode === 'loop'
                        ? 'bg-[var(--bg-surface)] text-[var(--ink-primary)] font-medium'
                        : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                    }`}
                  >
                    Ambient loop
                  </button>
                </div>

                <div>
                  <div className="flex items-baseline justify-between">
                    <label htmlFor="mix-custom" className="text-xs text-[var(--ink-secondary)]">
                      Recording level
                    </label>
                    <span className="text-xs text-[var(--ink-muted)] tabular-nums">
                      {Math.round(preferences.soundMix.custom * 100)}%
                    </span>
                  </div>
                  <input
                    id="mix-custom"
                    type="range"
                    min={0}
                    max={1}
                    step={0.01}
                    value={preferences.soundMix.custom}
                    onChange={(e) => onUpdateMix('custom', parseFloat(e.target.value))}
                    className="cairn-slider"
                  />
                </div>

                {preferences.customAudioMode === 'hit' && (
                  <button
                    type="button"
                    onClick={() =>
                      onUpdatePreferences({
                        customAudioBlendWithDrum: !preferences.customAudioBlendWithDrum,
                      })
                    }
                    className="flex min-h-[40px] w-full items-center justify-between text-left text-xs text-[var(--ink-secondary)] cursor-pointer"
                  >
                    <span>Blend with synthesized felt drum</span>
                    <span className="text-[var(--ink-primary)]">
                      {preferences.customAudioBlendWithDrum ? 'On' : 'Solo'}
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="text-xs text-[var(--ink-muted)] underline underline-offset-4 hover:text-[var(--ink-primary)] cursor-pointer"
                >
                  Replace file
                </button>
              </div>
            )}

            {uploadError && (
              <p className="text-xs text-[#b56350]" role="alert">
                {uploadError}
              </p>
            )}
          </section>

          <hr className="border-[var(--hairline)]" />

          {/* Shared Presence Toggle */}
          <section>
            <button
              type="button"
              onClick={() =>
                onUpdatePreferences({ sharedPresence: !preferences.sharedPresence })
              }
              className="flex min-h-[48px] w-full items-center justify-between gap-4 text-left cursor-pointer"
            >
              <div>
                <p className="text-sm text-[var(--ink-primary)]">Shared earth cadence</p>
                <p className="mt-0.5 text-xs text-[var(--ink-muted)]">
                  Outer halo of quiet lights breathing together at six breaths per minute
                </p>
              </div>
              <span className="text-xs text-[var(--ink-primary)] shrink-0">
                {preferences.sharedPresence ? 'On' : 'Off'}
              </span>
            </button>
          </section>

          <div className="pt-1">
            <PWAInstallButton variant="panel" />
          </div>
        </div>
      </div>
    </div>
  );
};
