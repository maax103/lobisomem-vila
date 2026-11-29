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
  private isPreviewing = false;
  private previewTimer: ReturnType<typeof setTimeout> | null = null;
  private activeVoiceSource: AudioBufferSourceNode | null = null;
  private voicePlaybackResolver: (() => void) | null = null;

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

  private clearPreviewTimer(): void {
    if (this.previewTimer !== null) {
      clearTimeout(this.previewTimer);
      this.previewTimer = null;
    }
  }

  async unlock(): Promise<void> {
    try {
      const ctx = this.ensureContext();
      if (ctx && ctx.state !== 'running') {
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

  private applyAmbienceGain(timeConstant = 0.18): void {
    if (!this.ctx || !this.ambienceGain) return;
    const base = this.mood === 'off' ? 0 : this.volume * 0.34;
    const target = this.ducked ? base * 0.25 : base;
    this.ambienceGain.gain.setTargetAtTime(target, this.ctx.currentTime, timeConstant);
  }

  setMood(nextMood: AmbienceMood): void {
    this.clearPreviewTimer();
    this.isPreviewing = false;
    this.applyMood(nextMood);
  }

  private applyMood(nextMood: AmbienceMood): void {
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

    if (ctx.state !== 'running') {
      void ctx.resume().catch(() => undefined);
    }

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
      filter.frequency.value = nextMood === 'night' ? 680 : nextMood === 'tension' ? 820 : 1050;

      noise.connect(filter);
      filter.connect(this.ambienceGain);
      noise.start();
      this.ambienceSource = noise;

      // Drone suave audível também em alto-falantes de celular
      const osc = ctx.createOscillator();
      const oscGain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = nextMood === 'night' ? 146.83 : nextMood === 'tension' ? 164.81 : 220;
      oscGain.gain.value = 0.24;
      osc.connect(oscGain);
      oscGain.connect(this.ambienceGain);
      osc.start();
      this.ambienceOsc = osc;

      this.applyAmbienceGain();
    } catch {
      // ignora erro de AudioContext bloqueado
    }
  }

  previewVolume(volume: number): void {
    const clamped = Math.min(1, Math.max(0, volume));
    this.volume = clamped;
    this.clearPreviewTimer();

    const ctx = this.ensureContext();
    if (ctx && ctx.state !== 'running') {
      void ctx.resume().catch(() => undefined);
    }

    if (clamped <= 0.001) {
      if (this.isPreviewing) {
        this.stopPreview();
      } else {
        this.applyAmbienceGain(0.04);
      }
      return;
    }

    if (this.mood === 'off') {
      this.isPreviewing = true;
      this.applyMood('night');
    }
    this.applyAmbienceGain(0.04);

    if (this.isPreviewing) {
      this.previewTimer = setTimeout(() => {
        this.stopPreview();
      }, 2600);
    }
  }

  stopPreview(): void {
    this.clearPreviewTimer();
    if (this.isPreviewing) {
      this.isPreviewing = false;
      this.applyMood('off');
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
    if (ctx.state !== 'running') {
      void ctx.resume().catch(() => undefined);
    }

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
      } else if (kind === 'timer_alarm') {
        const ringOffsets = [0, 0.55, 1.1];
        for (const ringStart of ringOffsets) {
          [0, 0.09, 0.18, 0.27].forEach((pulseOffset, pulseIdx) => {
            const osc = ctx.createOscillator();
            const overtone = ctx.createOscillator();
            const pulseGain = ctx.createGain();
            const startAt = now + ringStart + pulseOffset;
            const freq = pulseIdx % 2 === 0 ? 880 : 1174.66;

            osc.type = 'triangle';
            osc.frequency.value = freq;
            overtone.type = 'sine';
            overtone.frequency.value = freq * 2;

            pulseGain.gain.setValueAtTime(0.001, startAt);
            pulseGain.gain.linearRampToValueAtTime(0.18, startAt + 0.015);
            pulseGain.gain.exponentialRampToValueAtTime(0.001, startAt + 0.085);

            osc.connect(pulseGain);
            overtone.connect(pulseGain);
            pulseGain.connect(this.masterGain!);

            osc.start(startAt);
            overtone.start(startAt);
            osc.stop(startAt + 0.09);
            overtone.stop(startAt + 0.09);
          });
        }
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

  setVoicePlaybackRate(rate: number): void {
    if (this.activeVoiceSource) {
      this.activeVoiceSource.playbackRate.value = rate;
    }
  }

  stopVoicePlayback(): void {
    const source = this.activeVoiceSource;
    this.activeVoiceSource = null;
    if (source) {
      source.onended = null;
      try {
        source.stop();
        source.disconnect();
      } catch {
        // ignore
      }
    }
    const resolve = this.voicePlaybackResolver;
    this.voicePlaybackResolver = null;
    resolve?.();
  }

  async playWavBlob(wavBlob: Blob, rate: number): Promise<boolean> {
    const ctx = this.ensureContext();
    if (
      !ctx ||
      !this.masterGain ||
      typeof ctx.decodeAudioData !== 'function' ||
      typeof ctx.createBufferSource !== 'function' ||
      typeof wavBlob.arrayBuffer !== 'function'
    ) {
      return false;
    }

    if (ctx.state !== 'running') {
      await ctx.resume();
    }

    const raw = await wavBlob.arrayBuffer();
    const audioBuffer = await ctx.decodeAudioData(raw.slice(0));

    this.stopVoicePlayback();

    const source = ctx.createBufferSource();
    source.buffer = audioBuffer;
    source.playbackRate.value = rate;
    source.connect(this.masterGain);
    this.activeVoiceSource = source;

    await new Promise<void>((resolve) => {
      let finished = false;
      const done = () => {
        if (finished) return;
        finished = true;
        if (this.activeVoiceSource === source) {
          this.activeVoiceSource = null;
        }
        if (this.voicePlaybackResolver === done) {
          this.voicePlaybackResolver = null;
        }
        try {
          source.disconnect();
        } catch {
          // ignore
        }
        resolve();
      };

      this.voicePlaybackResolver = done;
      source.onended = done;
      source.start(0);
    });

    return true;
  }
}
