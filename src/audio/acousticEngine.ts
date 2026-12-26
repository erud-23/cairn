import type { BreathPhase, CustomAudioMode, SoundMix } from '../types';

// Warm F major / D minor pentatonic frequencies tuned for wooden chimes and bowls
const PENTATONIC_SCALE = [
  174.61, // F3
  196.0,  // G3
  220.0,  // A3
  261.63, // C4
  293.66, // D4
  349.23, // F4
  392.0,  // G4
  440.0,  // A4
  523.25, // C5
];

export class AcousticEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private dryBus: GainNode | null = null;
  private reverbNode: ConvolverNode | null = null;
  private reverbReturn: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;

  private noiseWhiteBuffer: AudioBuffer | null = null;
  private noisePinkBuffer: AudioBuffer | null = null;
  private noiseBrownBuffer: AudioBuffer | null = null;

  // Continuous ambience nodes
  private ambienceRunning = false;
  private windGain: GainNode | null = null;
  private rainGain: GainNode | null = null;
  private droneGain: GainNode | null = null;
  private customLoopGain: GainNode | null = null;
  private ambienceDisposables: Array<{ stop?: () => void; disconnect: () => void }> = [];

  // Custom user audio
  private customBuffer: AudioBuffer | null = null;
  private customMode: CustomAudioMode = 'hit';
  private customBlendWithDrum = true;
  private customLoopSource: AudioBufferSourceNode | null = null;

  private mix: SoundMix = {
    master: 0.78,
    drum: 0.68,
    chimes: 0.56,
    wind: 0.42,
    rain: 0.28,
    drone: 0.24,
    custom: 0.72,
  };

  private isSessionActive = false;

  public get currentTime(): number {
    return this.ctx ? this.ctx.currentTime : 0;
  }

  public get isReady(): boolean {
    return this.ctx !== null && this.ctx.state === 'running';
  }

  /**
   * Unlocks Web Audio on the first user gesture for zero-latency touch response.
   */
  public async ensureUnlocked(): Promise<AudioContext> {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx({ latencyHint: 'interactive' });
      this.setupGraph(this.ctx);
      this.generateNoiseBuffers(this.ctx);
    }

    if (this.ctx.state === 'suspended') {
      await this.ctx.resume();
    }

    return this.ctx;
  }

  private setupGraph(ctx: AudioContext) {
    // Gentle master dynamics keeps overlapping chimes/drums organic & never harsh
    this.compressor = ctx.createDynamicsCompressor();
    this.compressor.threshold.value = -14;
    this.compressor.knee.value = 18;
    this.compressor.ratio.value = 2.4;
    this.compressor.attack.value = 0.015;
    this.compressor.release.value = 0.28;

    this.masterGain = ctx.createGain();
    this.masterGain.gain.value = this.mix.master;

    this.dryBus = ctx.createGain();
    this.dryBus.gain.value = 1.0;

    this.reverbNode = ctx.createConvolver();
    this.reverbNode.buffer = this.createWoodenRoomImpulse(ctx, 2.8, 2.6);

    this.reverbReturn = ctx.createGain();
    this.reverbReturn.gain.value = 0.42;

    this.dryBus.connect(this.compressor);
    this.dryBus.connect(this.reverbNode);
    this.reverbNode.connect(this.reverbReturn);
    this.reverbReturn.connect(this.compressor);

    this.compressor.connect(this.masterGain);
    this.masterGain.connect(ctx.destination);
  }

  private createWoodenRoomImpulse(ctx: AudioContext, durationSec: number, decay: number): AudioBuffer {
    const rate = ctx.sampleRate;
    const length = Math.floor(rate * durationSec);
    const impulse = ctx.createBuffer(2, length, rate);

    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < length; i++) {
        const t = i / length;
        // Soft natural onset (8ms) avoids metallic slapback
        const onset = Math.min(1, i / (rate * 0.008));
        const env = onset * Math.pow(1 - t, decay);
        const white = Math.random() * 2 - 1;
        // Gentle lowpass damping simulates warm cedar walls
        lp = lp * 0.62 + white * 0.38;
        data[i] = lp * env;
      }
    }
    return impulse;
  }

  private generateNoiseBuffers(ctx: AudioContext) {
    const length = ctx.sampleRate * 4;

    // White buffer (filtered into felt transient & soft rain droplets)
    this.noiseWhiteBuffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const wd = this.noiseWhiteBuffer.getChannelData(0);
    for (let i = 0; i < length; i++) wd[i] = Math.random() * 2 - 1;

    // Pink buffer (Paul Kellet's warm filter for organic rainfall)
    this.noisePinkBuffer = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = this.noisePinkBuffer.getChannelData(ch);
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.1538520;
        b3 = 0.86650 * b3 + white * 0.3104856;
        b4 = 0.55000 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.0168980;
        d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.085;
        b6 = white * 0.115926;
      }
    }

    // Brown buffer (deep, unhurried wind through pines)
    this.noiseBrownBuffer = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = this.noiseBrownBuffer.getChannelData(ch);
      let last = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        d[i] = (last + 0.02 * white) / 1.02;
        last = d[i];
        d[i] *= 2.8;
      }
    }
  }

  public setMix(nextMix: SoundMix) {
    this.mix = nextMix;
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const tc = 0.08;

    this.masterGain?.gain.setTargetAtTime(nextMix.master, now, tc);
    if (this.isSessionActive && this.ambienceRunning) {
      this.windGain?.gain.setTargetAtTime(nextMix.wind * 0.38, now, 0.25);
      this.rainGain?.gain.setTargetAtTime(nextMix.rain * 0.34, now, 0.25);
      this.droneGain?.gain.setTargetAtTime(nextMix.drone * 0.18, now, 0.35);
      const loopTarget = this.customBuffer && this.customMode === 'loop' ? nextMix.custom * 0.55 : 0;
      this.customLoopGain?.gain.setTargetAtTime(loopTarget, now, 0.25);
    }
  }

  public setCustomConfig(mode: CustomAudioMode, blendWithDrum: boolean) {
    this.customMode = mode;
    this.customBlendWithDrum = blendWithDrum;
    if (this.isSessionActive && this.ambienceRunning) {
      this.syncCustomLoopState();
    }
  }

  public async decodeAndLoadCustomAudio(data: ArrayBuffer, mode: CustomAudioMode): Promise<number> {
    const ctx = await this.ensureUnlocked();
    // Clone buffer because decodeAudioData detaches the passed ArrayBuffer
    const copy = data.slice(0);
    const decoded = await ctx.decodeAudioData(copy);
    this.customBuffer = decoded;
    this.customMode = mode;
    if (this.isSessionActive && this.ambienceRunning) {
      this.syncCustomLoopState();
    }
    return decoded.duration;
  }

  public clearCustomBuffer() {
    this.customBuffer = null;
    this.stopCustomLoopSource();
  }

  private stopCustomLoopSource() {
    if (this.customLoopSource) {
      try {
        this.customLoopSource.stop();
        this.customLoopSource.disconnect();
      } catch {
        // Already stopped
      }
      this.customLoopSource = null;
    }
  }

  private syncCustomLoopState() {
    if (!this.ctx || !this.customLoopGain) return;
    const now = this.ctx.currentTime;
    if (this.customBuffer && this.customMode === 'loop' && this.isSessionActive) {
      if (!this.customLoopSource) {
        const src = this.ctx.createBufferSource();
        src.buffer = this.customBuffer;
        src.loop = true;
        const filter = this.ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 5200;
        src.connect(filter);
        filter.connect(this.customLoopGain);
        src.start(now);
        this.customLoopSource = src;
      }
      this.customLoopGain.gain.setTargetAtTime(this.mix.custom * 0.55, now, 0.35);
    } else {
      this.customLoopGain.gain.setTargetAtTime(0, now, 0.25);
      const srcToStop = this.customLoopSource;
      this.customLoopSource = null;
      if (srcToStop) {
        setTimeout(() => {
          try {
            srcToStop.stop();
            srcToStop.disconnect();
          } catch {
            // noop
          }
        }, 650);
      }
    }
  }

  public async startAmbience() {
    const ctx = await this.ensureUnlocked();
    this.isSessionActive = true;

    if (this.ambienceRunning) {
      const now = ctx.currentTime;
      this.windGain?.gain.setTargetAtTime(this.mix.wind * 0.38, now, 0.9);
      this.rainGain?.gain.setTargetAtTime(this.mix.rain * 0.34, now, 1.1);
      this.droneGain?.gain.setTargetAtTime(this.mix.drone * 0.18, now, 1.4);
      this.syncCustomLoopState();
      return;
    }

    if (!this.dryBus || !this.noiseBrownBuffer || !this.noisePinkBuffer) return;

    this.ambienceRunning = true;
    const now = ctx.currentTime;

    // 1. Forest wind layer: brown noise swept by slow organic LFOs
    const windSrc = ctx.createBufferSource();
    windSrc.buffer = this.noiseBrownBuffer;
    windSrc.loop = true;

    const windLp = ctx.createBiquadFilter();
    windLp.type = 'lowpass';
    windLp.frequency.value = 260;
    windLp.Q.value = 0.7;

    const windLfo = ctx.createOscillator();
    windLfo.type = 'sine';
    windLfo.frequency.value = 0.08;
    const windLfoDepth = ctx.createGain();
    windLfoDepth.gain.value = 155;
    windLfo.connect(windLfoDepth);
    windLfoDepth.connect(windLp.frequency);

    const windSecondLfo = ctx.createOscillator();
    windSecondLfo.type = 'sine';
    windSecondLfo.frequency.value = 0.031;
    const windSecondGain = ctx.createGain();
    windSecondGain.gain.value = 0.25;

    this.windGain = ctx.createGain();
    this.windGain.gain.setValueAtTime(0.0001, now);
    this.windGain.gain.exponentialRampToValueAtTime(Math.max(0.0001, this.mix.wind * 0.38), now + 2.2);

    const windModAmp = ctx.createGain();
    windModAmp.gain.value = 0.78;
    windSecondLfo.connect(windSecondGain);
    windSecondGain.connect(windModAmp.gain);

    windSrc.connect(windLp);
    windLp.connect(windModAmp);
    windModAmp.connect(this.windGain);
    this.windGain.connect(this.dryBus);

    windSrc.start(now);
    windLfo.start(now);
    windSecondLfo.start(now);

    // 2. Soft rain layer: pink noise through warm shelving & subtle resonant hush
    const rainSrc = ctx.createBufferSource();
    rainSrc.buffer = this.noisePinkBuffer;
    rainSrc.loop = true;

    const rainHp = ctx.createBiquadFilter();
    rainHp.type = 'highpass';
    rainHp.frequency.value = 480;

    const rainLp = ctx.createBiquadFilter();
    rainLp.type = 'lowpass';
    rainLp.frequency.value = 2600;
    rainLp.Q.value = 0.4;

    const rainLfo = ctx.createOscillator();
    rainLfo.type = 'sine';
    rainLfo.frequency.value = 0.055;
    const rainLfoDepth = ctx.createGain();
    rainLfoDepth.gain.value = 420;
    rainLfo.connect(rainLfoDepth);
    rainLfoDepth.connect(rainLp.frequency);

    this.rainGain = ctx.createGain();
    this.rainGain.gain.setValueAtTime(0.0001, now);
    this.rainGain.gain.exponentialRampToValueAtTime(Math.max(0.0001, this.mix.rain * 0.34), now + 2.6);

    rainSrc.connect(rainHp);
    rainHp.connect(rainLp);
    rainLp.connect(this.rainGain);
    this.rainGain.connect(this.dryBus);

    rainSrc.start(now);
    rainLfo.start(now);

    // 3. Earth drone: serene F2 + C3 fifth with gentle breathing filter
    const droneOsc1 = ctx.createOscillator();
    droneOsc1.type = 'triangle';
    droneOsc1.frequency.value = 87.31; // F2

    const droneOsc2 = ctx.createOscillator();
    droneOsc2.type = 'sine';
    droneOsc2.frequency.value = 130.81; // C3

    const droneOsc3 = ctx.createOscillator();
    droneOsc3.type = 'sine';
    droneOsc3.frequency.value = 174.61; // F3 faint shimmer
    const droneOsc3Gain = ctx.createGain();
    droneOsc3Gain.gain.value = 0.22;

    const droneFilter = ctx.createBiquadFilter();
    droneFilter.type = 'lowpass';
    droneFilter.frequency.value = 210;
    droneFilter.Q.value = 0.9;

    const droneLfo = ctx.createOscillator();
    droneLfo.type = 'sine';
    droneLfo.frequency.value = 0.1; // ~6 breaths/min gentle shimmer
    const droneLfoDepth = ctx.createGain();
    droneLfoDepth.gain.value = 70;
    droneLfo.connect(droneLfoDepth);
    droneLfoDepth.connect(droneFilter.frequency);

    this.droneGain = ctx.createGain();
    this.droneGain.gain.setValueAtTime(0.0001, now);
    this.droneGain.gain.exponentialRampToValueAtTime(Math.max(0.0001, this.mix.drone * 0.18), now + 3.0);

    droneOsc1.connect(droneFilter);
    droneOsc2.connect(droneFilter);
    droneOsc3.connect(droneOsc3Gain);
    droneOsc3Gain.connect(droneFilter);
    droneFilter.connect(this.droneGain);
    this.droneGain.connect(this.dryBus);

    droneOsc1.start(now);
    droneOsc2.start(now);
    droneOsc3.start(now);
    droneLfo.start(now);

    // 4. Custom loop bus
    this.customLoopGain = ctx.createGain();
    this.customLoopGain.gain.value = 0;
    this.customLoopGain.connect(this.dryBus);
    this.syncCustomLoopState();

    this.ambienceDisposables = [
      windSrc, windLfo, windSecondLfo, rainSrc, rainLfo,
      droneOsc1, droneOsc2, droneOsc3, droneLfo,
      this.windGain, this.rainGain, this.droneGain, this.customLoopGain,
    ];
  }

  public fadeOutAmbience(durationSec = 1.6) {
    this.isSessionActive = false;
    if (!this.ctx || !this.ambienceRunning) return;
    const now = this.ctx.currentTime;
    const tc = durationSec * 0.35;
    this.windGain?.gain.setTargetAtTime(0.0001, now, tc);
    this.rainGain?.gain.setTargetAtTime(0.0001, now, tc);
    this.droneGain?.gain.setTargetAtTime(0.0001, now, tc);
    this.customLoopGain?.gain.setTargetAtTime(0.0001, now, tc);

    const stopAt = Math.ceil((durationSec + 0.6) * 1000);
    setTimeout(() => {
      if (!this.isSessionActive) {
        this.teardownAmbience();
      }
    }, stopAt);
  }

  private teardownAmbience() {
    this.stopCustomLoopSource();
    for (const node of this.ambienceDisposables) {
      try {
        node.stop?.();
        node.disconnect();
      } catch {
        // Already stopped
      }
    }
    this.ambienceDisposables = [];
    this.windGain = null;
    this.rainGain = null;
    this.droneGain = null;
    this.customLoopGain = null;
    this.ambienceRunning = false;
  }

  /**
   * Triggers a warm, organic felt frame drum beat (optionally with a soft resting second "dub" pulse).
   * When custom audio is loaded in 'hit' mode, plays the user's drum recording cleanly.
   */
  public playHeartbeatPulse(
    when: number,
    intensity = 1.0,
    bpm = 58,
    includeSecondHeartbeat = true
  ) {
    if (!this.ctx || !this.dryBus) return;
    const t = Math.max(when, this.ctx.currentTime);

    const hasCustomHit = this.customBuffer && this.customMode === 'hit';
    const shouldPlaySynth = !hasCustomHit || this.customBlendWithDrum;

    if (hasCustomHit && this.mix.custom > 0.01) {
      this.playCustomHit(t, intensity * this.mix.custom);
    }

    if (shouldPlaySynth && this.mix.drum > 0.01) {
      const level = this.mix.drum * intensity;
      // Primary soft felt thump ("lub")
      this.synthesizeFeltDrum(t, level, 64, 1.0);
      if (includeSecondHeartbeat) {
        // Natural cardiac diastole offset scales subtly as heart rate slows
        const lubDubOffset = Math.min(0.32, Math.max(0.2, (60 / bpm) * 0.255));
        this.synthesizeFeltDrum(t + lubDubOffset, level * 0.56, 56, 0.72);
      }
    }
  }

  private playCustomHit(when: number, volume: number) {
    if (!this.ctx || !this.dryBus || !this.customBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.customBuffer;
    // Slight organic pitch variation keeps repeated hits alive
    src.playbackRate.value = 0.985 + Math.random() * 0.03;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(Math.min(1.0, volume * 0.85), when);

    src.connect(gain);
    gain.connect(this.dryBus);
    src.start(when);
  }

  private synthesizeFeltDrum(when: number, volume: number, baseFreq: number, brightness: number) {
    if (!this.ctx || !this.dryBus) return;
    const ctx = this.ctx;

    // 1. Primary low membrane fundamental
    const bodyOsc = ctx.createOscillator();
    bodyOsc.type = 'sine';
    bodyOsc.frequency.setValueAtTime(baseFreq * 1.62, when);
    bodyOsc.frequency.exponentialRampToValueAtTime(baseFreq, when + 0.085);
    bodyOsc.frequency.exponentialRampToValueAtTime(baseFreq * 0.88, when + 0.52);

    const bodyGain = ctx.createGain();
    bodyGain.gain.setValueAtTime(0.0001, when);
    bodyGain.gain.linearRampToValueAtTime(volume * 0.55, when + 0.012);
    bodyGain.gain.exponentialRampToValueAtTime(0.0001, when + 0.56);

    bodyOsc.connect(bodyGain);
    bodyGain.connect(this.dryBus);
    bodyOsc.start(when);
    bodyOsc.stop(when + 0.62);

    // 2. Second circular membrane mode (warm wooden skin body)
    const skinOsc = ctx.createOscillator();
    skinOsc.type = 'triangle';
    skinOsc.frequency.setValueAtTime(baseFreq * 2.45, when);
    skinOsc.frequency.exponentialRampToValueAtTime(baseFreq * 1.56, when + 0.09);

    const skinFilter = ctx.createBiquadFilter();
    skinFilter.type = 'lowpass';
    skinFilter.frequency.value = 180 + brightness * 110;

    const skinGain = ctx.createGain();
    skinGain.gain.setValueAtTime(0.0001, when);
    skinGain.gain.linearRampToValueAtTime(volume * 0.2, when + 0.01);
    skinGain.gain.exponentialRampToValueAtTime(0.0001, when + 0.26);

    skinOsc.connect(skinFilter);
    skinFilter.connect(skinGain);
    skinGain.connect(this.dryBus);
    skinOsc.start(when);
    skinOsc.stop(when + 0.3);

    // 3. Soft felt mallet transient
    if (this.noiseWhiteBuffer) {
      const mallet = ctx.createBufferSource();
      mallet.buffer = this.noiseWhiteBuffer;
      const malletFilter = ctx.createBiquadFilter();
      malletFilter.type = 'bandpass';
      malletFilter.frequency.value = 190 + brightness * 140;
      malletFilter.Q.value = 1.1;

      const malletGain = ctx.createGain();
      malletGain.gain.setValueAtTime(0.0001, when);
      malletGain.gain.linearRampToValueAtTime(volume * 0.14, when + 0.005);
      malletGain.gain.exponentialRampToValueAtTime(0.0001, when + 0.065);

      mallet.connect(malletFilter);
      malletFilter.connect(malletGain);
      malletGain.connect(this.dryBus);
      mallet.start(when, Math.random() * 1.5, 0.08);
    }
  }

  /**
   * Gentle wooden / harmonic chime cue marking breath phase transitions.
   */
  public playBreathCue(phase: BreathPhase, when?: number) {
    if (!this.ctx || !this.dryBus || this.mix.chimes < 0.01) return;
    const t = when ? Math.max(when, this.ctx.currentTime) : this.ctx.currentTime;
    const baseLevel = this.mix.chimes * 0.42;

    if (phase === 'inhale') {
      this.synthesizeWoodChime(t, PENTATONIC_SCALE[3], baseLevel * 0.9, 2.8);
    } else if (phase === 'hold') {
      this.synthesizeWoodChime(t, PENTATONIC_SCALE[5], baseLevel * 0.65, 2.2);
    } else if (phase === 'exhale') {
      this.synthesizeWoodChime(t, PENTATONIC_SCALE[1], baseLevel * 0.85, 3.2);
    } else if (phase === 'rest') {
      this.synthesizeWoodChime(t, PENTATONIC_SCALE[0], baseLevel * 0.52, 2.8);
    }
  }

  /**
   * Serene zero-latency resonance triggered when the user gently taps the canvas.
   * Lower region resonates the felt frame drum; mid/upper regions sing warm pentatonic chimes.
   */
  public async triggerTouchResonance(normalizedX: number, normalizedY: number): Promise<'drum' | 'chime'> {
    const ctx = await this.ensureUnlocked();
    const now = ctx.currentTime;

    if (normalizedY > 0.72) {
      // Lower third evokes grounded hand drum touch
      const pitchShift = 58 + normalizedX * 22;
      if (this.customBuffer && this.customMode === 'hit' && this.mix.custom > 0.01) {
        this.playCustomHit(now, this.mix.custom * 0.85);
      }
      if (this.mix.drum > 0.01 || !(this.customBuffer && this.customMode === 'hit')) {
        this.synthesizeFeltDrum(now, Math.max(0.28, this.mix.drum * 0.82), pitchShift, 1.0);
      }
      return 'drum';
    }

    // Mid/upper region plays soft wooden/harmonic pentatonic resonance
    const clampedX = Math.max(0, Math.min(0.999, normalizedX));
    const idx = Math.floor(clampedX * PENTATONIC_SCALE.length);
    const freq = PENTATONIC_SCALE[idx];
    const volume = Math.max(0.18, this.mix.chimes * 0.58);
    this.synthesizeWoodChime(now, freq, volume, 2.9);
    return 'chime';
  }

  private synthesizeWoodChime(when: number, freq: number, volume: number, durationSec: number) {
    if (!this.ctx || !this.dryBus) return;
    const ctx = this.ctx;

    // Warm fundamental tone
    const osc1 = ctx.createOscillator();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(freq, when);

    const g1 = ctx.createGain();
    g1.gain.setValueAtTime(0.0001, when);
    g1.gain.linearRampToValueAtTime(volume * 0.52, when + 0.018);
    g1.gain.exponentialRampToValueAtTime(0.0001, when + durationSec);

    osc1.connect(g1);
    g1.connect(this.dryBus);
    osc1.start(when);
    osc1.stop(when + durationSec + 0.05);

    // Soft singing-bowl fifth / wood harmonic overtone
    const osc2 = ctx.createOscillator();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(freq * 2.003, when);

    const g2 = ctx.createGain();
    g2.gain.setValueAtTime(0.0001, when);
    g2.gain.linearRampToValueAtTime(volume * 0.14, when + 0.012);
    g2.gain.exponentialRampToValueAtTime(0.0001, when + durationSec * 0.58);

    osc2.connect(g2);
    g2.connect(this.dryBus);
    osc2.start(when);
    osc2.stop(when + durationSec * 0.65);

    // Whisper-soft marimba attack (3rd partial, rapid decay)
    const osc3 = ctx.createOscillator();
    osc3.type = 'triangle';
    osc3.frequency.setValueAtTime(freq * 2.98, when);

    const g3 = ctx.createGain();
    g3.gain.setValueAtTime(0.0001, when);
    g3.gain.linearRampToValueAtTime(volume * 0.06, when + 0.004);
    g3.gain.exponentialRampToValueAtTime(0.0001, when + 0.24);

    osc3.connect(g3);
    g3.connect(this.dryBus);
    osc3.start(when);
    osc3.stop(when + 0.28);
  }

  /**
   * Gentle descending resonant cadence marking natural session completion.
   */
  public playClosingCadence() {
    if (!this.ctx || !this.dryBus) return;
    const now = this.ctx.currentTime;
    const level = Math.max(0.24, this.mix.chimes * 0.52);
    this.synthesizeWoodChime(now, 349.23, level, 4.2);          // F4
    this.synthesizeWoodChime(now + 0.9, 261.63, level * 0.9, 4.6); // C4
    this.synthesizeWoodChime(now + 1.85, 174.61, level * 0.95, 5.4); // F3
  }

  public async previewCustomAudio() {
    const ctx = await this.ensureUnlocked();
    if (!this.customBuffer || !this.dryBus) return;
    const src = ctx.createBufferSource();
    src.buffer = this.customBuffer;
    const gain = ctx.createGain();
    gain.gain.value = Math.min(1, this.mix.custom * 0.85);
    src.connect(gain);
    gain.connect(this.dryBus);
    src.start(ctx.currentTime);
    // Cap preview at 6 seconds so long loops don't run forever during settings preview
    src.stop(ctx.currentTime + Math.min(this.customBuffer.duration, 6));
  }

  public dispose() {
    this.teardownAmbience();
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
