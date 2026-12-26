import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { SlidersHorizontal, Volume2, VolumeX } from 'lucide-react';
import { AcousticEngine } from './audio/acousticEngine';
import { AboutSheet } from './components/AboutSheet';
import { ClosingReflection } from './components/ClosingReflection';
import { PWAInstallButton } from './components/PWAInstallButton';
import { SanctuaryCanvas, type RippleEvent } from './components/SanctuaryCanvas';
import { SoundSheet } from './components/SoundSheet';
import { CLOSING_REFLECTIONS } from './data/reflections';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import {
  BREATH_PATTERNS,
  DEFAULT_PREFERENCES,
  DURATION_OPTIONS,
  ENTRAINMENT_CURVES,
  type BreathPhase,
  type CustomAudioMeta,
  type SanctuaryPreferences,
  type SessionStatus,
  type SessionSummary,
  type SoundMix,
} from './types';
import {
  clearCustomAudio,
  loadCustomAudio,
  saveCustomAudio,
} from './utils/audioStorage';

const PREFS_KEY = 'cairn_preferences_v1';
const NOTE_KEY = 'cairn_reflection_note_v1';
const LAST_REFLECTION_KEY = 'cairn_last_reflection_idx';

function readPreferences(): SanctuaryPreferences {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return DEFAULT_PREFERENCES;
    const parsed = JSON.parse(raw) as Partial<SanctuaryPreferences>;
    return {
      ...DEFAULT_PREFERENCES,
      ...parsed,
      soundMix: {
        ...DEFAULT_PREFERENCES.soundMix,
        ...(parsed.soundMix ?? {}),
      },
    };
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${String(rem).padStart(2, '0')}`;
}

function phaseLabel(phase: BreathPhase): string {
  switch (phase) {
    case 'inhale':
      return 'Inhale';
    case 'hold':
      return 'Hold softly';
    case 'exhale':
      return 'Exhale';
    case 'rest':
      return 'Rest';
  }
}

export default function App() {
  const isOnline = useOnlineStatus();

  const [preferences, setPreferences] = useState<SanctuaryPreferences>(readPreferences);
  const [sessionStatus, setSessionStatus] = useState<SessionStatus>('idle');
  const [soundOpen, setSoundOpen] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);
  const [isMuted, setIsMuted] = useState(false);

  const [customAudioMeta, setCustomAudioMeta] = useState<CustomAudioMeta | null>(null);
  const [savedNote, setSavedNote] = useState<string>(() => {
    try {
      return localStorage.getItem(NOTE_KEY) ?? '';
    } catch {
      return '';
    }
  });

  // Live session UI indicators (calm & minimal)
  const [currentPhase, setCurrentPhase] = useState<BreathPhase>('inhale');
  const [currentBpm, setCurrentBpm] = useState<number>(68);
  const [displaySeconds, setDisplaySeconds] = useState<number>(0);
  const [progressFraction, setProgressFraction] = useState<number>(0);
  const [lastRipple, setLastRipple] = useState<RippleEvent | null>(null);

  const [sessionSummary, setSessionSummary] = useState<SessionSummary>({
    elapsedSeconds: 0,
    startBpm: 68,
    endBpm: 52,
    breathCycles: 0,
    taps: 0,
    endedNaturally: true,
  });
  const [reflectionIndex, setReflectionIndex] = useState<number>(0);

  // Refs for smooth 60fps canvas + lookahead Web Audio clock
  const engineRef = useRef<AcousticEngine | null>(null);
  const breathLevelRef = useRef<number>(0.3);
  const pulseGlowRef = useRef<number>(0);
  const rippleIdRef = useRef<number>(1);
  const sessionStartRef = useRef<number>(0);
  const nextBeatAudioTimeRef = useRef<number>(0);
  const lastBreathPhaseRef = useRef<BreathPhase | null>(null);
  const breathCycleCountRef = useRef<number>(0);
  const tapCountRef = useRef<number>(0);
  const prefsRef = useRef<SanctuaryPreferences>(preferences);
  const mutedRef = useRef<boolean>(isMuted);

  prefsRef.current = preferences;
  mutedRef.current = isMuted;

  const activePattern = useMemo(
    () =>
      BREATH_PATTERNS.find((p) => p.id === preferences.breathPatternId) ??
      BREATH_PATTERNS[1],
    [preferences.breathPatternId]
  );

  const activeCurve = useMemo(
    () =>
      ENTRAINMENT_CURVES.find((c) => c.id === preferences.entrainmentId) ??
      ENTRAINMENT_CURVES[0],
    [preferences.entrainmentId]
  );

  // Keep engine instance ready & dispose cleanly on unmount
  useEffect(() => {
    const engine = new AcousticEngine();
    engine.setMix(preferences.soundMix);
    engine.setCustomConfig(preferences.customAudioMode, preferences.customAudioBlendWithDrum);
    engineRef.current = engine;

    // Load saved custom drum metadata on mount without unlocking AudioContext before a user gesture
    loadCustomAudio().then((record) => {
      if (!record) return;
      setCustomAudioMeta({
        fileName: record.fileName,
        duration: 0,
        mode: record.mode,
        sizeBytes: record.sizeBytes,
      });
    });

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync Dawn / Dusk theme class on <html> and browser status bar color
  useEffect(() => {
    const root = document.documentElement;
    const meta = document.getElementById('theme-color-meta');
    if (preferences.themeMode === 'dusk') {
      root.classList.add('dark');
      meta?.setAttribute('content', '#141714');
    } else {
      root.classList.remove('dark');
      meta?.setAttribute('content', '#f5f2eb');
    }
  }, [preferences.themeMode]);

  // Persist user preferences privately to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify(preferences));
    } catch {
      // Ignore quota or private-mode errors
    }
  }, [preferences]);

  // Keep Web Audio mixer synced in real time
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.setMix(
      isMuted
        ? { ...preferences.soundMix, master: 0 }
        : preferences.soundMix
    );
    engine.setCustomConfig(preferences.customAudioMode, preferences.customAudioBlendWithDrum);
  }, [preferences.soundMix, preferences.customAudioMode, preferences.customAudioBlendWithDrum, isMuted]);

  const updatePreferences = useCallback((patch: Partial<SanctuaryPreferences>) => {
    setPreferences((prev) => ({ ...prev, ...patch }));
  }, []);

  const updateMix = useCallback((key: keyof SoundMix, value: number) => {
    setPreferences((prev) => ({
      ...prev,
      soundMix: { ...prev.soundMix, [key]: value },
    }));
  }, []);

  const handleSaveNote = useCallback((text: string) => {
    setSavedNote(text);
    try {
      localStorage.setItem(NOTE_KEY, text);
    } catch {
      // Ignore storage errors
    }
  }, []);

  const emitRipple = useCallback((x: number, y: number, kind: RippleEvent['kind']) => {
    rippleIdRef.current += 1;
    setLastRipple({
      id: rippleIdRef.current,
      x,
      y,
      kind,
      timestamp: performance.now(),
    });
  }, []);

  const pickNextReflection = useCallback(() => {
    let prevIdx = -1;
    try {
      prevIdx = Number(localStorage.getItem(LAST_REFLECTION_KEY) ?? '-1');
    } catch {
      prevIdx = -1;
    }
    const candidates = CLOSING_REFLECTIONS.map((_, i) => i).filter((i) => i !== prevIdx);
    const chosen = candidates[Math.floor(Math.random() * candidates.length)] ?? 0;
    try {
      localStorage.setItem(LAST_REFLECTION_KEY, String(chosen));
    } catch {
      // noop
    }
    setReflectionIndex(chosen);
  }, []);

  const finishSession = useCallback(
    (endedNaturally: boolean) => {
      const engine = engineRef.current;
      const elapsedSec = Math.max(0, (performance.now() - sessionStartRef.current) / 1000);
      const curve =
        ENTRAINMENT_CURVES.find((c) => c.id === prefsRef.current.entrainmentId) ??
        ENTRAINMENT_CURVES[0];
      const totalDurationSec =
        prefsRef.current.durationMinutes > 0
          ? prefsRef.current.durationMinutes * 60
          : 12 * 60;
      const frac = Math.min(1, elapsedSec / totalDurationSec);
      const easedFrac = 1 - Math.pow(1 - frac, 1.5);
      const endBpm = Math.round(curve.startBpm + (curve.endBpm - curve.startBpm) * easedFrac);

      engine?.fadeOutAmbience(endedNaturally ? 2.4 : 1.2);
      if (endedNaturally) {
        engine?.playClosingCadence();
      }

      if (endedNaturally || elapsedSec >= 15) {
        pickNextReflection();
        setSessionSummary({
          elapsedSeconds: elapsedSec,
          startBpm: curve.startBpm,
          endBpm,
          breathCycles: breathCycleCountRef.current,
          taps: tapCountRef.current,
          endedNaturally,
        });
        setSessionStatus('complete');
      } else {
        setSessionStatus('idle');
      }
    },
    [pickNextReflection]
  );

  const startSession = useCallback(async () => {
    const engine = engineRef.current;
    if (!engine) return;

    await engine.ensureUnlocked();
    if (customAudioMeta && customAudioMeta.duration === 0) {
      const record = await loadCustomAudio();
      if (record) {
        try {
          const dur = await engine.decodeAndLoadCustomAudio(record.data, prefsRef.current.customAudioMode);
          setCustomAudioMeta({
            fileName: record.fileName,
            duration: dur,
            mode: prefsRef.current.customAudioMode,
            sizeBytes: record.sizeBytes,
          });
        } catch {
          // Skip gracefully if file is corrupted
        }
      }
    }
    await engine.startAmbience();

    const curve =
      ENTRAINMENT_CURVES.find((c) => c.id === prefsRef.current.entrainmentId) ??
      ENTRAINMENT_CURVES[0];

    sessionStartRef.current = performance.now();
    breathCycleCountRef.current = 0;
    tapCountRef.current = 0;
    lastBreathPhaseRef.current = null;
    nextBeatAudioTimeRef.current = engine.currentTime + 0.35;

    setCurrentBpm(curve.startBpm);
    setCurrentPhase('inhale');
    setProgressFraction(0);
    setDisplaySeconds(
      prefsRef.current.durationMinutes > 0 ? prefsRef.current.durationMinutes * 60 : 0
    );
    setSoundOpen(false);
    setAboutOpen(false);
    setSessionStatus('active');
  }, [customAudioMeta]);

  // Main real-time session scheduler (breath easing + heart-rate entrainment lookahead)
  useEffect(() => {
    if (sessionStatus !== 'active') return;

    let rafId = 0;
    let lastUiTick = 0;
    let beatGlowTimers: number[] = [];

    const tick = () => {
      const engine = engineRef.current;
      const nowMs = performance.now();
      const elapsedSec = (nowMs - sessionStartRef.current) / 1000;

      const durationMin = prefsRef.current.durationMinutes;
      const totalDurationSec = durationMin > 0 ? durationMin * 60 : 0;
      const isTimed = totalDurationSec > 0;

      if (isTimed && elapsedSec >= totalDurationSec) {
        finishSession(true);
        return;
      }

      // Compute smooth breath cycle phase & organic 0..1 level
      const pattern =
        BREATH_PATTERNS.find((p) => p.id === prefsRef.current.breathPatternId) ??
        BREATH_PATTERNS[1];
      const cycleLen = pattern.inhale + pattern.hold + pattern.exhale + pattern.rest;
      const cyclePos = elapsedSec % cycleLen;

      let phase: BreathPhase = 'inhale';
      let targetBreath = 0.5;

      if (cyclePos < pattern.inhale) {
        phase = 'inhale';
        const p = cyclePos / pattern.inhale;
        // Sinusoidal ease-in-out feels lungs gently filling
        targetBreath = 0.5 - 0.5 * Math.cos(p * Math.PI);
      } else if (cyclePos < pattern.inhale + pattern.hold) {
        phase = 'hold';
        targetBreath = 1.0;
      } else if (cyclePos < pattern.inhale + pattern.hold + pattern.exhale) {
        phase = 'exhale';
        const p = (cyclePos - pattern.inhale - pattern.hold) / pattern.exhale;
        targetBreath = 0.5 + 0.5 * Math.cos(p * Math.PI);
      } else {
        phase = 'rest';
        targetBreath = 0.0;
      }

      breathLevelRef.current = targetBreath;

      if (lastBreathPhaseRef.current !== phase) {
        if (lastBreathPhaseRef.current !== null && phase === 'inhale') {
          breathCycleCountRef.current += 1;
        }
        lastBreathPhaseRef.current = phase;
        setCurrentPhase(phase);
        engine?.playBreathCue(phase);
      }

      // Smooth heart-rate entrainment curve (slows gently over the session or 12m in open mode)
      const curve =
        ENTRAINMENT_CURVES.find((c) => c.id === prefsRef.current.entrainmentId) ??
        ENTRAINMENT_CURVES[0];
      const entrainmentHorizon = isTimed ? totalDurationSec : 12 * 60;
      const rawFrac = Math.min(1, elapsedSec / entrainmentHorizon);
      const easedFrac = 1 - Math.pow(1 - rawFrac, 1.5);
      const liveBpm = curve.startBpm + (curve.endBpm - curve.startBpm) * easedFrac;

      // Precise Web Audio lookahead beat scheduler
      if (engine && engine.isReady) {
        const audioNow = engine.currentTime;
        const scheduleAhead = 0.14;
        while (nextBeatAudioTimeRef.current < audioNow + scheduleAhead) {
          const beatTime = Math.max(audioNow, nextBeatAudioTimeRef.current);
          const interval = 60 / liveBpm;
          // Slightly gentler drum volume during soft hold & exhale rest
          const beatIntensity = phase === 'inhale' ? 0.94 : phase === 'hold' ? 0.78 : 0.7;
          engine.playHeartbeatPulse(beatTime, beatIntensity, liveBpm, true);

          // Queue matching visual heartbeat glow & subtle ripple
          const delayMs = Math.max(0, (beatTime - audioNow) * 1000);
          const tId = window.setTimeout(() => {
            pulseGlowRef.current = Math.min(1, pulseGlowRef.current + 0.78);
            emitRipple(0.5, prefsRef.current.visualMode === 'tree' ? 0.56 : 0.46, 'drum');
          }, delayMs);
          beatGlowTimers.push(tId);
          if (beatGlowTimers.length > 12) {
            beatGlowTimers = beatGlowTimers.slice(-8);
          }

          nextBeatAudioTimeRef.current = beatTime + interval;
        }
      }

      // Throttle text clock updates to ~4Hz for zero jitter and minimal React work
      if (nowMs - lastUiTick > 220) {
        lastUiTick = nowMs;
        setCurrentBpm(Math.round(liveBpm));
        setDisplaySeconds(isTimed ? Math.max(0, totalDurationSec - elapsedSec) : elapsedSec);
        setProgressFraction(isTimed ? rawFrac : (cyclePos / cycleLen));
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      for (const id of beatGlowTimers) window.clearTimeout(id);
    };
  }, [sessionStatus, finishSession, emitRipple]);

  const handleCanvasTap = useCallback(
    async (nx: number, ny: number) => {
      if (soundOpen || aboutOpen) return;
      const engine = engineRef.current;
      if (!engine) return;
      tapCountRef.current += 1;
      const kind = await engine.triggerTouchResonance(nx, ny);
      pulseGlowRef.current = Math.min(1, pulseGlowRef.current + (kind === 'drum' ? 0.65 : 0.32));
      emitRipple(nx, ny, kind);
    },
    [soundOpen, aboutOpen, emitRipple]
  );

  // Subtle keyboard navigation: Escape closes sheets, Space triggers calm resonance when active
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping = target && (target.tagName === 'TEXTAREA' || target.tagName === 'INPUT');
      if (e.key === 'Escape') {
        if (soundOpen) setSoundOpen(false);
        if (aboutOpen) setAboutOpen(false);
        return;
      }
      if (isTyping || soundOpen || aboutOpen) return;
      if (e.code === 'Space' && sessionStatus === 'active') {
        e.preventDefault();
        handleCanvasTap(0.35 + Math.random() * 0.3, 0.45);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [soundOpen, aboutOpen, sessionStatus, handleCanvasTap]);

  const handleUploadCustomAudio = useCallback(
    async (file: File) => {
      const engine = engineRef.current;
      if (!engine) return;
      const data = await file.arrayBuffer();
      const duration = await engine.decodeAndLoadCustomAudio(data, preferences.customAudioMode);
      await saveCustomAudio({
        fileName: file.name,
        mimeType: file.type || 'audio/mpeg',
        sizeBytes: file.size,
        mode: preferences.customAudioMode,
        data,
        savedAt: Date.now(),
      });
      setCustomAudioMeta({
        fileName: file.name,
        duration,
        mode: preferences.customAudioMode,
        sizeBytes: file.size,
      });
    },
    [preferences.customAudioMode]
  );

  const handlePreviewCustomAudio = useCallback(async () => {
    const engine = engineRef.current;
    if (!engine) return;
    if (customAudioMeta && customAudioMeta.duration === 0) {
      const record = await loadCustomAudio();
      if (record) {
        try {
          const dur = await engine.decodeAndLoadCustomAudio(record.data, prefsRef.current.customAudioMode);
          setCustomAudioMeta({
            fileName: record.fileName,
            duration: dur,
            mode: prefsRef.current.customAudioMode,
            sizeBytes: record.sizeBytes,
          });
        } catch {
          return;
        }
      }
    }
    engine.previewCustomAudio();
  }, [customAudioMeta]);

  const handleRemoveCustomAudio = useCallback(async () => {
    engineRef.current?.clearCustomBuffer();
    await clearCustomAudio();
    setCustomAudioMeta(null);
  }, []);

  const activeReflection = CLOSING_REFLECTIONS[reflectionIndex] ?? CLOSING_REFLECTIONS[0];

  return (
    <div className="relative h-full w-full overflow-hidden bg-[var(--bg-canvas)] text-[var(--ink-primary)] transition-colors duration-700">
      {/* Living 60fps tactile centerpiece canvas */}
      <SanctuaryCanvas
        visualMode={preferences.visualMode}
        themeMode={preferences.themeMode}
        sessionStatus={sessionStatus}
        breathLevelRef={breathLevelRef}
        pulseGlowRef={pulseGlowRef}
        windIntensity={preferences.soundMix.wind}
        sharedPresence={preferences.sharedPresence}
        lastRipple={lastRipple}
        onCanvasTap={handleCanvasTap}
      />

      {/* Minimal 3-Zone Top Bar — gently recedes during active practice */}
      <header
        className={`fixed top-0 left-0 right-0 z-30 flex items-center justify-between gap-4 px-5 pt-safe pb-3 sm:px-8 transition-opacity duration-700 ${
          sessionStatus === 'active'
            ? 'opacity-45 hover:opacity-100 focus-within:opacity-100'
            : 'opacity-100'
        }`}
      >
        {/* Zone 1: Single wordmark */}
        <button
          type="button"
          onClick={() => {
            if (sessionStatus === 'complete') setSessionStatus('idle');
          }}
          className="font-serif text-[22px] font-normal tracking-tight text-[var(--ink-primary)] whitespace-nowrap shrink-0 cursor-pointer"
        >
          Cairn
        </button>

        {/* Zone 2: Clean typographic navigation */}
        <nav className="flex items-center gap-5 sm:gap-7" aria-label="Primary navigation">
          <button
            type="button"
            onClick={() => setSoundOpen(true)}
            className="min-h-[40px] text-sm text-[var(--ink-secondary)] transition-colors hover:text-[var(--ink-primary)] underline-offset-4 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
          >
            Sound
          </button>
          <button
            type="button"
            onClick={() => setAboutOpen(true)}
            className="min-h-[40px] text-sm text-[var(--ink-secondary)] transition-colors hover:text-[var(--ink-primary)] underline-offset-4 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
          >
            Philosophy
          </button>
          <span className="hidden sm:inline-flex">
            <PWAInstallButton variant="quiet" />
          </span>
        </nav>

        {/* Zone 3: Single serene primary action */}
        <div className="flex items-center shrink-0">
          {sessionStatus === 'active' ? (
            <button
              type="button"
              onClick={() => finishSession(false)}
              className="inline-flex min-h-[40px] items-center justify-center rounded-full border border-[var(--hairline-strong)] px-4 text-sm text-[var(--ink-primary)] transition-colors hover:bg-[var(--bg-surface)] whitespace-nowrap shrink-0 cursor-pointer"
            >
              End
            </button>
          ) : (
            <button
              type="button"
              onClick={startSession}
              className="inline-flex min-h-[40px] items-center justify-center rounded-full bg-[var(--ink-primary)] px-4 text-sm font-medium text-[var(--bg-canvas)] transition-opacity hover:opacity-90 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Begin
            </button>
          )}
        </div>
      </header>

      {/* Main Viewport Foreground Choreography */}
      <main className="pointer-events-none fixed inset-0 z-20 flex flex-col items-center justify-between pt-20 pb-safe">
        {sessionStatus === 'idle' && (
          <>
            {/* Quiet poetic whisper high enough to leave the Orb / Tree fully unobstructed */}
            <div className="px-6 text-center animate-gentle-in">
              <h1 className="font-serif text-[clamp(1.75rem,3.6vw,2.65rem)] font-light leading-[1.2] tracking-tight text-[var(--ink-primary)] [text-wrap:balance]">
                Slow the pulse. Return to earth.
              </h1>
            </div>

            {/* Natural thumb-zone bottom controls */}
            <div className="pointer-events-auto flex w-full max-w-md flex-col items-center px-6 pb-2 sm:pb-5 animate-gentle-in">
              {/* Quiet duration selector */}
              <div
                className="flex items-center justify-center gap-1 rounded-full bg-[var(--bg-elevated)] p-1 backdrop-blur-md border border-[var(--hairline)]"
                role="group"
                aria-label="Session length"
              >
                {DURATION_OPTIONS.map((opt) => {
                  const selected = preferences.durationMinutes === opt.minutes;
                  return (
                    <button
                      key={opt.minutes}
                      type="button"
                      onClick={() => updatePreferences({ durationMinutes: opt.minutes })}
                      className={`min-h-[40px] rounded-full px-3 text-xs sm:px-3.5 sm:text-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        selected
                          ? 'bg-[var(--bg-canvas)] text-[var(--ink-primary)] font-medium shadow-sm'
                          : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>

              {/* Single focal CTA */}
              <button
                type="button"
                onClick={startSession}
                className="mt-4 inline-flex min-h-[50px] min-w-[200px] items-center justify-center rounded-full bg-[var(--ink-primary)] px-8 text-sm font-medium tracking-wide text-[var(--bg-canvas)] transition-transform duration-150 hover:opacity-92 active:scale-[0.98] whitespace-nowrap shrink-0 cursor-pointer"
              >
                Begin session
              </button>

              {/* Clean unboxed metadata summary + quiet Orb/Tree switcher */}
              <div className="mt-4 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-xs text-[var(--ink-muted)]">
                <button
                  type="button"
                  onClick={() =>
                    updatePreferences({
                      visualMode: preferences.visualMode === 'orb' ? 'tree' : 'orb',
                    })
                  }
                  className="hover:text-[var(--ink-primary)] underline-offset-4 hover:underline transition-colors cursor-pointer"
                >
                  {preferences.visualMode === 'orb' ? 'Orb view' : 'Tree view'}
                </button>
                <span aria-hidden="true">·</span>
                <span>{activePattern.label}</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">
                  {activeCurve.startBpm === activeCurve.endBpm
                    ? `${activeCurve.startBpm} bpm`
                    : `${activeCurve.startBpm} to ${activeCurve.endBpm} bpm`}
                </span>
                <span aria-hidden="true">·</span>
                <span>Touch to resonate</span>
              </div>
            </div>
          </>
        )}

        {sessionStatus === 'active' && (
          <>
            <div className="h-4" aria-hidden="true" />

            {/* Serene breathing cue positioned calmly below the focal orb/tree */}
            <div className="flex w-full max-w-sm flex-col items-center px-6 pb-3 sm:pb-6">
              <p
                key={currentPhase}
                className="font-serif text-[clamp(2rem,4.5vw,2.75rem)] font-light tracking-wide text-[var(--ink-primary)] animate-gentle-in"
                aria-live="polite"
              >
                {phaseLabel(currentPhase)}
              </p>

              {/* Razor-thin session horizon line */}
              <div className="mt-5 h-[1.5px] w-44 overflow-hidden rounded-full bg-[var(--hairline-strong)]">
                <div
                  className="h-full origin-left bg-[var(--ink-primary)]/70 transition-transform duration-300"
                  style={{ transform: `scaleX(${Math.max(0.01, Math.min(1, progressFraction))})` }}
                />
              </div>

              {/* Whisper-quiet tabular session figures + effortless audio icons */}
              <div className="pointer-events-auto mt-4 flex items-center gap-4 text-xs text-[var(--ink-muted)] tabular-nums">
                <span>
                  {formatClock(displaySeconds)}
                  {preferences.durationMinutes === 0 ? ' elapsed' : ''}
                </span>
                <span aria-hidden="true">·</span>
                <span>{currentBpm} bpm</span>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={() => setIsMuted((m) => !m)}
                  aria-label={isMuted ? 'Unmute audio' : 'Mute audio'}
                  className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-full text-[var(--ink-secondary)] transition-colors hover:text-[var(--ink-primary)] cursor-pointer"
                >
                  {isMuted ? (
                    <VolumeX className="h-4 w-4 stroke-[1.5]" />
                  ) : (
                    <Volume2 className="h-4 w-4 stroke-[1.5]" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setSoundOpen(true)}
                  aria-label="Adjust sound layers"
                  className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-full text-[var(--ink-secondary)] transition-colors hover:text-[var(--ink-primary)] cursor-pointer"
                >
                  <SlidersHorizontal className="h-3.5 w-3.5 stroke-[1.5]" />
                </button>
              </div>
            </div>
          </>
        )}

        {sessionStatus === 'complete' && (
          <div className="pointer-events-auto flex h-full w-full items-center justify-center">
            <ClosingReflection
              reflection={activeReflection}
              summary={sessionSummary}
              onReturn={() => setSessionStatus('idle')}
              onBeginAgain={startSession}
              savedNote={savedNote}
              onSaveNote={handleSaveNote}
            />
          </div>
        )}
      </main>

      {/* Non-intrusive quiet offline indicator */}
      {!isOnline && (
        <p
          role="status"
          className="pointer-events-none fixed bottom-3 left-5 z-30 text-xs text-[var(--ink-muted)]"
        >
          Offline · Running locally
        </p>
      )}

      {/* Quiet bottom/side drawers */}
      <SoundSheet
        open={soundOpen}
        onClose={() => setSoundOpen(false)}
        preferences={preferences}
        onUpdatePreferences={updatePreferences}
        onUpdateMix={updateMix}
        customAudioMeta={customAudioMeta}
        onUploadCustomAudio={handleUploadCustomAudio}
        onPreviewCustomAudio={handlePreviewCustomAudio}
        onRemoveCustomAudio={handleRemoveCustomAudio}
      />

      <AboutSheet open={aboutOpen} onClose={() => setAboutOpen(false)} />
    </div>
  );
}
