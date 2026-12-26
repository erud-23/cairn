export type VisualMode = 'orb' | 'tree';
export type ThemeMode = 'dusk' | 'dawn';
export type SessionStatus = 'idle' | 'active' | 'complete';
export type BreathPhase = 'inhale' | 'hold' | 'exhale' | 'rest';
export type CustomAudioMode = 'hit' | 'loop';

export interface BreathPattern {
  id: string;
  label: string;
  description: string;
  inhale: number;
  hold: number;
  exhale: number;
  rest: number;
}

export interface EntrainmentCurve {
  id: string;
  label: string;
  description: string;
  startBpm: number;
  endBpm: number;
}

export interface SoundMix {
  master: number;
  drum: number;
  chimes: number;
  wind: number;
  rain: number;
  drone: number;
  custom: number;
}

export interface CustomAudioMeta {
  fileName: string;
  duration: number;
  mode: CustomAudioMode;
  sizeBytes: number;
}

export interface SanctuaryPreferences {
  visualMode: VisualMode;
  themeMode: ThemeMode;
  durationMinutes: number; // 0 = open-ended
  breathPatternId: string;
  entrainmentId: string;
  sharedPresence: boolean;
  soundMix: SoundMix;
  customAudioMode: CustomAudioMode;
  customAudioBlendWithDrum: boolean;
}

export interface SessionSummary {
  elapsedSeconds: number;
  startBpm: number;
  endBpm: number;
  breathCycles: number;
  taps: number;
  endedNaturally: boolean;
}

export interface ReflectionEntry {
  id: string;
  quote: string;
  attribution: string;
  prompt: string;
}

export const BREATH_PATTERNS: BreathPattern[] = [
  {
    id: 'coherent',
    label: 'Coherent',
    description: '5 in · 5 out',
    inhale: 5,
    hold: 0,
    exhale: 5,
    rest: 0,
  },
  {
    id: 'relaxing',
    label: 'Relaxing',
    description: '4 in · 6 out',
    inhale: 4,
    hold: 0,
    exhale: 6,
    rest: 0,
  },
  {
    id: 'equal',
    label: 'Box',
    description: '4 in · 4 hold · 4 out · 4 rest',
    inhale: 4,
    hold: 4,
    exhale: 4,
    rest: 4,
  },
  {
    id: 'deep',
    label: 'Evening',
    description: '4 in · 7 hold · 8 out',
    inhale: 4,
    hold: 7,
    exhale: 8,
    rest: 0,
  },
];

export const ENTRAINMENT_CURVES: EntrainmentCurve[] = [
  {
    id: 'winddown',
    label: 'Gradual Slowing',
    description: '68 to 52 bpm',
    startBpm: 68,
    endBpm: 52,
  },
  {
    id: 'deeprest',
    label: 'Deep Rest',
    description: '60 to 46 bpm',
    startBpm: 60,
    endBpm: 46,
  },
  {
    id: 'steady',
    label: 'Steady Pulse',
    description: '56 bpm constant',
    startBpm: 56,
    endBpm: 56,
  },
];

export const DURATION_OPTIONS = [
  { label: '3 min', minutes: 3 },
  { label: '5 min', minutes: 5 },
  { label: '10 min', minutes: 10 },
  { label: '15 min', minutes: 15 },
  { label: 'Open', minutes: 0 },
];

export const DEFAULT_PREFERENCES: SanctuaryPreferences = {
  visualMode: 'orb',
  themeMode: 'dusk',
  durationMinutes: 10,
  breathPatternId: 'relaxing',
  entrainmentId: 'winddown',
  sharedPresence: true,
  soundMix: {
    master: 0.78,
    drum: 0.68,
    chimes: 0.56,
    wind: 0.42,
    rain: 0.28,
    drone: 0.24,
    custom: 0.72,
  },
  customAudioMode: 'hit',
  customAudioBlendWithDrum: true,
};
