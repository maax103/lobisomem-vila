import type { AmbienceMood, SfxKind } from '../api/types';

export class AmbienceEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private ambienceGain: GainNode | null = null;
  private ambienceSource: AudioBufferSourceNode | null = null;
  private ambienceOsc: OscillatorNode | null = null;
  private mood: AmbienceMood = 'off';
  private volume = 0.35;
  private ducked = false;
  private muted = false;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 1;
      this.masterGain.connect(this.ctx.destination);

      this.ambienceGain = this.ctx.createGain();
      this.ambienceGain.gain.value = 0;
      this.ambienceGain.connect(this.masterGain);
    }
    return this.ctx;
  }

  async unlock(): Promise<void> {
    try {
      const ctx = this.ensureContext();
      if (ctx && ctx.state === 'suspended') {
        await ctx.resume();
      }
    } catch {
      // ignora em ambientes sem áudio
    }
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.ctx && this.masterGain) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 1, this.ctx.currentTime, 0.05);
    }
  }

  setVolume(volume: number): void {
    this.volume = Math.min(1, Math.max(0, volume));
    this.applyAmbienceGain();
  }

  setDucking(active: boolean): void {
    this.ducked = active;
    this.applyAmbienceGain();
  }

  private applyAmbienceGain(): void {
    if (!this.ctx || !this.ambienceGain) return;
    const base = this.mood === 'off' ? 0 : this.volume * 0.22;
    const target = this.ducked ? base * 0.25 : base;
    this.ambienceGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.18);
  }

  setMood(nextMood: AmbienceMood): void {
    if (this.mood === nextMood && this.ambienceSource) {
      return;
    }
    this.mood = nextMood;

    if (nextMood === 'off') {
      this.stopAmbienceNodes();
      this.applyAmbienceGain();
      return;
    }

    const ctx = this.ensureContext();
    if (!ctx || !this.ambienceGain) return;

    this.stopAmbienceNodes();

    try {
      // Ruído filtrado contínuo para mascarar movimentos sutis na roda durante a noite
      const bufferSeconds = 3;
      const sampleRate = ctx.sampleRate;
      const buffer = ctx.createBuffer(1, bufferSeconds * sampleRate, sampleRate);
      const data = buffer.getChannelData(0);
      let lastOut = 0;
      for (let i = 0; i < data.length; i++) {
        const white = Math.random() * 2 - 1;
        lastOut = (lastOut + 0.03 * white) / 1.03;
        data[i] = lastOut * 2.4;
      }

      const noise = ctx.createBufferSource();
      noise.buffer = buffer;
      noise.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = nextMood === 'night' ? 420 : nextMood === 'tension' ? 560 : 720;

      noise.connect(filter);
      filter.connect(this.ambienceGain);
      noise.start();
      this.ambienceSource = noise;

      // Drone suave de base
      const osc = ctx.createOscillator();
      const oscGain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = nextMood === 'night' ? 73.42 : nextMood === 'tension' ? 82.41 : 110;
      oscGain.gain.value = 0.22;
      osc.connect(oscGain);
      oscGain.connect(this.ambienceGain);
      osc.start();
      this.ambienceOsc = osc;

      this.applyAmbienceGain();
    } catch {
      // ignora erro de AudioContext bloqueado
    }
  }

  private stopAmbienceNodes(): void {
    try {
      this.ambienceSource?.stop();
      this.ambienceSource?.disconnect();
    } catch {
      // ignore
    }
    try {
      this.ambienceOsc?.stop();
      this.ambienceOsc?.disconnect();
    } catch {
      // ignore
    }
    this.ambienceSource = null;
    this.ambienceOsc = null;
  }

  playSfx(kind: SfxKind): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    try {
      const now = ctx.currentTime;
      const gain = ctx.createGain();
      gain.connect(this.masterGain);

      if (kind === 'night_howl') {
        const osc = ctx.createOscillator();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(196, now);
        osc.frequency.exponentialRampToValueAtTime(293.66, now + 0.38);
        osc.frequency.exponentialRampToValueAtTime(146.83, now + 1.05);
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(0.14, now + 0.2);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 1.1);
        osc.connect(gain);
        osc.start(now);
        osc.stop(now + 1.15);
      } else if (kind === 'dawn_chime') {
        [523.25, 659.25, 783.99].forEach((freq, idx) => {
          const osc = ctx.createOscillator();
          const noteGain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.value = freq;
          noteGain.gain.setValueAtTime(0.001, now + idx * 0.11);
          noteGain.gain.linearRampToValueAtTime(0.11, now + idx * 0.11 + 0.04);
          noteGain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.11 + 0.75);
          osc.connect(noteGain);
          noteGain.connect(this.masterGain!);
          osc.start(now + idx * 0.11);
          osc.stop(now + idx * 0.11 + 0.8);
        });
      } else if (kind === 'heartbeat') {
        [0, 0.22].forEach((offset) => {
          const osc = ctx.createOscillator();
          const beatGain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(85, now + offset);
          osc.frequency.exponentialRampToValueAtTime(42, now + offset + 0.16);
          beatGain.gain.setValueAtTime(0.16, now + offset);
          beatGain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.18);
          osc.connect(beatGain);
          beatGain.connect(this.masterGain!);
          osc.start(now + offset);
          osc.stop(now + offset + 0.2);
        });
      } else if (kind === 'elimination') {
        const osc = ctx.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(160, now);
        osc.frequency.exponentialRampToValueAtTime(55, now + 0.45);
        gain.gain.setValueAtTime(0.12, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
        osc.connect(gain);
        osc.start(now);
        osc.stop(now + 0.55);
      } else if (kind === 'victory') {
        [392, 493.88, 587.33, 783.99].forEach((freq, idx) => {
          const osc = ctx.createOscillator();
          const noteGain = ctx.createGain();
          osc.type = 'triangle';
          osc.frequency.value = freq;
          noteGain.gain.setValueAtTime(0.001, now + idx * 0.09);
          noteGain.gain.linearRampToValueAtTime(0.12, now + idx * 0.09 + 0.04);
          noteGain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.09 + 0.9);
          osc.connect(noteGain);
          noteGain.connect(this.masterGain!);
          osc.start(now + idx * 0.09);
          osc.stop(now + idx * 0.09 + 0.95);
        });
      } else {
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.value = 540;
        gain.gain.setValueAtTime(0.05, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
        osc.connect(gain);
        osc.start(now);
        osc.stop(now + 0.07);
      }
    } catch {
      // ignora erro de SFX
    }
  }
}
