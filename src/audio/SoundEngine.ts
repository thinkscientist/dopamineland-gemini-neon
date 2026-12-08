import { AudioMetrics, REALMS } from '../types';

/**
 * Procedural Web Audio synthesizer & real-time FFT spectrum analyser.
 * Zero external sound files needed — produces lush pads, crystalline shimmers,
 * bubbly pops, euphoric chord bursts, and warp sweeps purely in Web Audio API.
 */
export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private analyser: AnalyserNode | null = null;
  private delayNode: DelayNode | null = null;
  private delayFeedback: GainNode | null = null;
  private delayFilter: BiquadFilterNode | null = null;

  private droneOscs: OscillatorNode[] = [];
  private droneGain: GainNode | null = null;
  private droneFilter: BiquadFilterNode | null = null;

  private chargeOsc: OscillatorNode | null = null;
  private chargeGain: GainNode | null = null;
  private chargeFilter: BiquadFilterNode | null = null;

  private freqBins: Uint8Array<ArrayBuffer> = new Uint8Array(64);
  private currentRealmIndex = 0;
  private muted = false;
  private initialized = false;
  private lastShimmerTime = 0;
  private arpeggioStep = 0;
  private pulseEnergy = 0;

  public async init(): Promise<void> {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        await this.ctx.resume();
      }
      return;
    }

    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    this.ctx = new AudioCtx();

    // Dynamics compressor keeps everything punchy and prevents clipping during big combos
    this.compressor = this.ctx.createDynamicsCompressor();
    this.compressor.threshold.value = -14;
    this.compressor.knee.value = 18;
    this.compressor.ratio.value = 6;
    this.compressor.attack.value = 0.005;
    this.compressor.release.value = 0.2;

    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = this.muted ? 0 : 0.72;

    this.analyser = this.ctx.createAnalyser();
    this.analyser.fftSize = 128;
    this.analyser.smoothingTimeConstant = 0.82;
    this.freqBins = new Uint8Array(this.analyser.frequencyBinCount);

    // Lush stereo-feel filtered feedback delay (acts like a dreamy space reverb)
    this.delayNode = this.ctx.createDelay(1.0);
    this.delayNode.delayTime.value = 0.34;
    this.delayFeedback = this.ctx.createGain();
    this.delayFeedback.gain.value = 0.42;
    this.delayFilter = this.ctx.createBiquadFilter();
    this.delayFilter.type = 'lowpass';
    this.delayFilter.frequency.value = 2800;

    const wetGain = this.ctx.createGain();
    wetGain.gain.value = 0.38;

    this.delayNode.connect(this.delayFilter);
    this.delayFilter.connect(this.delayFeedback);
    this.delayFeedback.connect(this.delayNode);
    this.delayFilter.connect(wetGain);
    wetGain.connect(this.compressor);

    this.compressor.connect(this.masterGain);
    this.masterGain.connect(this.analyser);
    this.analyser.connect(this.ctx.destination);

    this.setupAmbientDrone();
    this.setupChargeSynth();

    if (this.ctx.state === 'suspended') {
      await this.ctx.resume();
    }

    this.initialized = true;
    // Play a welcoming euphoric entry chord!
    this.playOverdrive();
  }

  private setupAmbientDrone(): void {
    if (!this.ctx || !this.compressor || !this.delayNode) return;

    this.droneFilter = this.ctx.createBiquadFilter();
    this.droneFilter.type = 'lowpass';
    this.droneFilter.frequency.value = 520;
    this.droneFilter.Q.value = 1.6;

    this.droneGain = this.ctx.createGain();
    this.droneGain.gain.value = 0.0001;
    this.droneGain.gain.exponentialRampToValueAtTime(0.11, this.ctx.currentTime + 2.5);

    this.droneFilter.connect(this.droneGain);
    this.droneGain.connect(this.compressor);
    this.droneGain.connect(this.delayNode);

    const notes = REALMS[this.currentRealmIndex].droneNotes;
    notes.forEach((freq, i) => {
      if (!this.ctx || !this.droneFilter) return;
      const osc = this.ctx.createOscillator();
      osc.type = i === 0 ? 'sine' : i === 1 ? 'triangle' : 'sawtooth';
      osc.frequency.value = freq;
      osc.detune.value = (i - 1.5) * 7;

      const subGain = this.ctx.createGain();
      subGain.gain.value = i === 0 ? 0.55 : i === 1 ? 0.3 : 0.12;

      osc.connect(subGain);
      subGain.connect(this.droneFilter);
      osc.start();
      this.droneOscs.push(osc);
    });
  }

  private setupChargeSynth(): void {
    if (!this.ctx || !this.compressor || !this.delayNode) return;
    this.chargeOsc = this.ctx.createOscillator();
    this.chargeOsc.type = 'sawtooth';
    this.chargeOsc.frequency.value = 130;

    this.chargeFilter = this.ctx.createBiquadFilter();
    this.chargeFilter.type = 'bandpass';
    this.chargeFilter.frequency.value = 300;
    this.chargeFilter.Q.value = 4.0;

    this.chargeGain = this.ctx.createGain();
    this.chargeGain.gain.value = 0.0001;

    this.chargeOsc.connect(this.chargeFilter);
    this.chargeFilter.connect(this.chargeGain);
    this.chargeGain.connect(this.compressor);
    this.chargeGain.connect(this.delayNode);
    this.chargeOsc.start();
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(muted ? 0.0 : 0.72, now, 0.06);
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public isReady(): boolean {
    return this.initialized;
  }

  public setRealm(realmIndex: number): void {
    this.currentRealmIndex = realmIndex;
    if (!this.ctx || !this.initialized) return;

    const now = this.ctx.currentTime;
    const notes = REALMS[realmIndex].droneNotes;
    this.droneOscs.forEach((osc, i) => {
      const target = notes[i % notes.length];
      osc.frequency.cancelScheduledValues(now);
      osc.frequency.setTargetAtTime(target, now, 0.45);
    });

    this.playWarp(realmIndex);
  }

  /** Modulate ambient filter gently over time & overdrive */
  public updateModulation(elapsed: number, overdrive: number, charge: number): void {
    this.pulseEnergy = Math.max(0, this.pulseEnergy * 0.92);

    if (!this.ctx || !this.initialized) return;
    const now = this.ctx.currentTime;

    if (this.droneFilter) {
      const lfo = Math.sin(elapsed * 0.45) * 180 + Math.cos(elapsed * 0.19) * 110;
      const targetCutoff = 480 + lfo + overdrive * 900 + charge * 750;
      this.droneFilter.frequency.setTargetAtTime(Math.max(180, targetCutoff), now, 0.1);
    }

    if (this.chargeGain && this.chargeOsc && this.chargeFilter) {
      if (charge > 0.02 && !this.muted) {
        const baseFreq = REALMS[this.currentRealmIndex].droneNotes[1] * (1 + charge * 1.8);
        this.chargeOsc.frequency.setTargetAtTime(baseFreq, now, 0.05);
        this.chargeFilter.frequency.setTargetAtTime(300 + charge * 2600, now, 0.05);
        this.chargeGain.gain.setTargetAtTime(charge * 0.16, now, 0.05);
      } else {
        this.chargeGain.gain.setTargetAtTime(0.0001, now, 0.08);
      }
    }
  }

  /** Crystalline pentatonic micro-pluck as cursor glides across the canvas */
  public playShimmer(normX: number, normY: number, speed: number): void {
    if (!this.ctx || !this.initialized || this.muted || !this.compressor || !this.delayNode) return;
    const now = this.ctx.currentTime;
    const minInterval = Math.max(0.065, 0.18 - speed * 0.08);
    if (now - this.lastShimmerTime < minInterval) return;
    this.lastShimmerTime = now;

    const scale = REALMS[this.currentRealmIndex].scale;
    const idx = Math.floor(Math.max(0, Math.min(0.999, (normX * 0.5 + 0.5) * 0.65 + (normY * 0.5 + 0.5) * 0.35)) * scale.length);
    const freq = scale[idx] * (Math.random() > 0.72 ? 2 : 1);

    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);

    const gain = this.ctx.createGain();
    const vol = Math.min(0.11, 0.03 + speed * 0.05);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(vol, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);

    osc.connect(gain);
    gain.connect(this.compressor);
    gain.connect(this.delayNode);

    osc.start(now);
    osc.stop(now + 0.45);
    this.pulseEnergy = Math.min(1, this.pulseEnergy + 0.12);
  }

  /** Juicy tactile bubble-marimba pop for interactive candy/chime hits */
  public playPop(combo = 1, pitchOffset = 0): void {
    this.pulseEnergy = Math.min(1, this.pulseEnergy + 0.48);
    if (!this.ctx || !this.initialized || this.muted || !this.compressor || !this.delayNode) return;

    const now = this.ctx.currentTime;
    const scale = REALMS[this.currentRealmIndex].scale;
    const idx = (this.arpeggioStep + pitchOffset + Math.min(combo, 8)) % scale.length;
    this.arpeggioStep = (this.arpeggioStep + 1) % scale.length;
    const freq = scale[idx];

    // Bubble pitch-drop sine
    const popOsc = this.ctx.createOscillator();
    popOsc.type = 'sine';
    popOsc.frequency.setValueAtTime(freq * 1.45, now);
    popOsc.frequency.exponentialRampToValueAtTime(freq, now + 0.045);

    // Sparkle overtone triangle
    const bellOsc = this.ctx.createOscillator();
    bellOsc.type = 'triangle';
    bellOsc.frequency.setValueAtTime(freq * 2.0, now);

    const popGain = this.ctx.createGain();
    popGain.gain.setValueAtTime(0.001, now);
    popGain.gain.linearRampToValueAtTime(0.24, now + 0.008);
    popGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.32);

    const bellGain = this.ctx.createGain();
    bellGain.gain.setValueAtTime(0.001, now);
    bellGain.gain.linearRampToValueAtTime(0.11, now + 0.006);
    bellGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.55);

    popOsc.connect(popGain);
    popGain.connect(this.compressor);
    popGain.connect(this.delayNode);

    bellOsc.connect(bellGain);
    bellGain.connect(this.compressor);
    bellGain.connect(this.delayNode);

    popOsc.start(now);
    popOsc.stop(now + 0.35);
    bellOsc.start(now);
    bellOsc.stop(now + 0.58);
  }

  /** Glassy celestial bell chime for Orbital Symphony & Synesthesia Garden */
  public playChime(noteIndex: number, intensity = 0.8): void {
    this.pulseEnergy = Math.min(1, this.pulseEnergy + 0.35);
    if (!this.ctx || !this.initialized || this.muted || !this.compressor || !this.delayNode) return;

    const now = this.ctx.currentTime;
    const scale = REALMS[this.currentRealmIndex].scale;
    const freq = scale[Math.abs(noteIndex) % scale.length];

    const carrier = this.ctx.createOscillator();
    const mod = this.ctx.createOscillator();
    const modGain = this.ctx.createGain();
    const env = this.ctx.createGain();

    carrier.type = 'sine';
    carrier.frequency.setValueAtTime(freq, now);
    mod.type = 'sine';
    mod.frequency.setValueAtTime(freq * 3.0, now);
    modGain.gain.setValueAtTime(freq * 0.75 * intensity, now);
    modGain.gain.exponentialRampToValueAtTime(0.01, now + 0.35);

    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.16 * intensity, now + 0.006);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 1.15);

    mod.connect(modGain);
    modGain.connect(carrier.frequency);
    carrier.connect(env);
    env.connect(this.compressor);
    env.connect(this.delayNode);

    carrier.start(now);
    mod.start(now);
    carrier.stop(now + 1.2);
    mod.stop(now + 1.2);
  }

  /** Massive juicy Dopamine Burst: sub punch + euphoric chord + cascading sparkles */
  public playBurst(combo = 1): void {
    this.pulseEnergy = 1.0;
    if (!this.ctx || !this.initialized || this.muted || !this.compressor || !this.delayNode) return;

    const now = this.ctx.currentTime;
    const scale = REALMS[this.currentRealmIndex].scale;

    // 1. Punchy sub-bass thump
    const sub = this.ctx.createOscillator();
    const subGain = this.ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(140, now);
    sub.frequency.exponentialRampToValueAtTime(42, now + 0.22);
    subGain.gain.setValueAtTime(0.38, now);
    subGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.35);
    sub.connect(subGain);
    subGain.connect(this.compressor);
    sub.start(now);
    sub.stop(now + 0.38);

    // 2. Euphoric staggered chord arpeggio
    const baseIdx = Math.min(combo % 5, scale.length - 4);
    const chordIndices = [baseIdx, baseIdx + 2, baseIdx + 4, (baseIdx + 6) % scale.length];

    chordIndices.forEach((sIdx, i) => {
      if (!this.ctx || !this.compressor || !this.delayNode) return;
      const t = now + i * 0.042;
      const freq = scale[sIdx % scale.length];

      const osc = this.ctx.createOscillator();
      osc.type = i % 2 === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, t);

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.14, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.95);

      osc.connect(g);
      g.connect(this.compressor);
      g.connect(this.delayNode);
      osc.start(t);
      osc.stop(t + 1.0);
    });
  }

  /** Lush sci-fi warp sweep when shifting realms */
  public playWarp(realmIndex: number): void {
    this.pulseEnergy = 0.85;
    if (!this.ctx || !this.initialized || this.muted || !this.compressor || !this.delayNode) return;

    const now = this.ctx.currentTime;
    const scale = REALMS[realmIndex].scale;

    // Sweeping shimmer
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(scale[0] * 0.5, now);
    osc.frequency.exponentialRampToValueAtTime(scale[4], now + 0.45);

    filter.type = 'bandpass';
    filter.Q.value = 3.5;
    filter.frequency.setValueAtTime(220, now);
    filter.frequency.exponentialRampToValueAtTime(3400, now + 0.35);
    filter.frequency.exponentialRampToValueAtTime(600, now + 0.85);

    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.16, now + 0.1);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.9);

    osc.connect(filter);
    filter.connect(g);
    g.connect(this.compressor);
    g.connect(this.delayNode);
    osc.start(now);
    osc.stop(now + 0.95);
  }

  /** Euphoria Overdrive ascending rainbow fanfare */
  public playOverdrive(): void {
    this.pulseEnergy = 1.0;
    if (!this.ctx || !this.initialized || this.muted || !this.compressor || !this.delayNode) return;

    const now = this.ctx.currentTime;
    const scale = REALMS[this.currentRealmIndex].scale;
    const notes = [0, 2, 4, 6, 7, 9, 11];

    notes.forEach((idx, i) => {
      if (!this.ctx || !this.compressor || !this.delayNode) return;
      const t = now + i * 0.055;
      const freq = scale[idx % scale.length];

      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.15, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 1.4);

      osc.connect(g);
      g.connect(this.compressor);
      g.connect(this.delayNode);
      osc.start(t);
      osc.stop(t + 1.45);
    });
  }

  /** Real-time audio metrics for driving Three.js shaders & visualizers */
  public getMetrics(elapsed: number): AudioMetrics {
    if (this.analyser && this.initialized && !this.muted) {
      this.analyser.getByteFrequencyData(this.freqBins);
      let bassSum = 0;
      let midSum = 0;
      let highSum = 0;
      const len = this.freqBins.length;
      const bassEnd = Math.floor(len * 0.18);
      const midEnd = Math.floor(len * 0.55);

      for (let i = 0; i < len; i++) {
        const v = this.freqBins[i] / 255;
        if (i < bassEnd) bassSum += v;
        else if (i < midEnd) midSum += v;
        else highSum += v;
      }

      const bass = Math.min(1, bassSum / Math.max(1, bassEnd) + this.pulseEnergy * 0.45);
      const mid = Math.min(1, midSum / Math.max(1, midEnd - bassEnd) + this.pulseEnergy * 0.3);
      const high = Math.min(1, highSum / Math.max(1, len - midEnd) + this.pulseEnergy * 0.25);
      const energy = Math.min(1, bass * 0.45 + mid * 0.35 + high * 0.2);

      return { bass, mid, high, energy, bins: this.freqBins };
    }

    // Before audio unlocks (or when muted), synthesize an organic phantom beat so visuals still breathe!
    const beat = Math.pow(0.5 + 0.5 * Math.sin(elapsed * 4.2), 3);
    const shimmer = 0.5 + 0.5 * Math.sin(elapsed * 2.1 + 1.2);
    const bass = Math.min(1, beat * 0.45 + this.pulseEnergy * 0.65);
    const mid = Math.min(1, shimmer * 0.35 + this.pulseEnergy * 0.45);
    const high = Math.min(1, (0.5 + 0.5 * Math.cos(elapsed * 6.3)) * 0.3 + this.pulseEnergy * 0.4);
    for (let i = 0; i < this.freqBins.length; i++) {
      const wave = 0.5 + 0.5 * Math.sin(elapsed * 4.0 + i * 0.35);
      this.freqBins[i] = Math.floor((wave * 0.38 + this.pulseEnergy * 0.5) * 255 * Math.exp(-i / 38));
    }

    return {
      bass,
      mid,
      high,
      energy: Math.min(1, bass * 0.45 + mid * 0.35 + high * 0.2),
      bins: this.freqBins,
    };
  }
}
