import type {
  AmbienceMood,
  NarrationPlaybackState,
  PiperVoiceId,
  SfxKind,
  SpeakOptions,
  TtsBackend,
} from '../api/types';
import { AmbienceEngine } from './ambienceEngine';
import { PiperTtsAdapter } from './piperAdapter';
import { WebSpeechAdapter } from './webSpeechAdapter';

interface QueuedSpeech {
  text: string;
  options: SpeakOptions;
}

export class NarratorController {
  private piper: PiperTtsAdapter;
  private webSpeech: WebSpeechAdapter;
  private ambience: AmbienceEngine;
  private listeners = new Set<(state: NarrationPlaybackState) => void>();
  private queue: QueuedSpeech[] = [];
  private processingQueue = false;
  private activeAudio: HTMLAudioElement | null = null;
  private activeAudioUrl: string | null = null;
  private wakeLockSentinel: { release: () => Promise<void> } | null = null;
  private playbackGeneration = 0;

  private state: NarrationPlaybackState = {
    isSpeaking: false,
    currentText: '',
    lastText: '',
    activeBackend: 'webspeech',
    preferredBackend: 'piper',
    voiceId: 'pt_BR-faber-medium',
    rate: 1.0,
    ambienceVolume: 0.35,
    sfxEnabled: true,
    muted: false,
    download: {
      status: 'idle',
      progress: 0,
      voiceId: 'pt_BR-faber-medium',
      cachedVoices: [],
    },
  };

  constructor(deps?: {
    piper?: PiperTtsAdapter;
    webSpeech?: WebSpeechAdapter;
    ambience?: AmbienceEngine;
  }) {
    this.piper = deps?.piper ?? new PiperTtsAdapter();
    this.webSpeech = deps?.webSpeech ?? new WebSpeechAdapter();
    this.ambience = deps?.ambience ?? new AmbienceEngine();
  }

  getState(): NarrationPlaybackState {
    return this.state;
  }

  subscribe(listener: (state: NarrationPlaybackState) => void): () => void {
    this.listeners.add(listener);
    listener(this.state);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(patch: Partial<NarrationPlaybackState>): void {
    this.state = { ...this.state, ...patch };
    for (const listener of this.listeners) {
      listener(this.state);
    }
  }

  async init(initial?: {
    backend?: TtsBackend;
    voiceId?: PiperVoiceId;
    rate?: number;
    ambienceVolume?: number;
    sfxEnabled?: boolean;
  }): Promise<void> {
    const voiceId = initial?.voiceId ?? this.state.voiceId;
    const preferredBackend = initial?.backend ?? this.state.preferredBackend;
    const rate = initial?.rate ?? this.state.rate;
    const ambienceVolume = initial?.ambienceVolume ?? this.state.ambienceVolume;
    const sfxEnabled = initial?.sfxEnabled ?? this.state.sfxEnabled;

    this.ambience.setVolume(ambienceVolume);
    this.emit({
      preferredBackend,
      voiceId,
      rate,
      ambienceVolume,
      sfxEnabled,
      download: {
        ...this.state.download,
        status: 'checking',
        voiceId,
      },
    });

    const cachedVoices = await this.piper.getStoredVoices();
    const hasSelectedCached = cachedVoices.includes(voiceId);

    this.emit({
      activeBackend:
        preferredBackend === 'silent'
          ? 'silent'
          : preferredBackend === 'piper' && hasSelectedCached
            ? 'piper'
            : 'webspeech',
      download: {
        status: hasSelectedCached ? 'ready' : 'idle',
        progress: hasSelectedCached ? 100 : 0,
        voiceId,
        cachedVoices,
      },
    });
  }

  async unlockAudio(): Promise<void> {
    await this.ambience.unlock();
  }

  async acquireWakeLock(): Promise<void> {
    try {
      const nav = navigator as unknown as {
        wakeLock?: { request: (type: 'screen') => Promise<{ release: () => Promise<void> }> };
      };
      if (nav.wakeLock && !this.wakeLockSentinel) {
        this.wakeLockSentinel = await nav.wakeLock.request('screen');
      }
    } catch {
      // ignora em navegadores sem Wake Lock
    }
  }

  async releaseWakeLock(): Promise<void> {
    try {
      await this.wakeLockSentinel?.release();
    } catch {
      // ignora
    }
    this.wakeLockSentinel = null;
  }

  async downloadPiperVoice(voiceId: PiperVoiceId = this.state.voiceId): Promise<boolean> {
    this.emit({
      voiceId,
      download: {
        ...this.state.download,
        status: 'downloading',
        progress: 0,
        voiceId,
        errorMessage: undefined,
      },
    });

    try {
      await this.piper.downloadVoice(voiceId, (pct) => {
        this.emit({
          download: {
            ...this.state.download,
            status: 'downloading',
            progress: pct,
            voiceId,
          },
        });
      });

      const cachedVoices = await this.piper.getStoredVoices();
      const confirmed = cachedVoices.includes(voiceId) ? cachedVoices : [...cachedVoices, voiceId];

      this.emit({
        preferredBackend: 'piper',
        activeBackend: 'piper',
        voiceId,
        download: {
          status: 'ready',
          progress: 100,
          voiceId,
          cachedVoices: confirmed,
        },
      });
      return true;
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Falha ao baixar modelo neural local.';
      this.emit({
        activeBackend: this.state.preferredBackend === 'silent' ? 'silent' : 'webspeech',
        download: {
          ...this.state.download,
          status: 'error',
          progress: 0,
          voiceId,
          errorMessage: message,
        },
      });
      return false;
    }
  }

  async removePiperVoice(voiceId: PiperVoiceId): Promise<void> {
    await this.piper.removeVoice(voiceId);
    const cachedVoices = await this.piper.getStoredVoices();
    const ready = cachedVoices.includes(this.state.voiceId);
    this.emit({
      activeBackend:
        this.state.preferredBackend === 'silent'
          ? 'silent'
          : ready && this.state.preferredBackend === 'piper'
            ? 'piper'
            : 'webspeech',
      download: {
        status: ready ? 'ready' : 'idle',
        progress: ready ? 100 : 0,
        voiceId: this.state.voiceId,
        cachedVoices,
      },
    });
  }

  setBackend(backend: TtsBackend): void {
    const ready = this.state.download.cachedVoices.includes(this.state.voiceId);
    const activeBackend: TtsBackend =
      backend === 'silent'
        ? 'silent'
        : backend === 'piper' && ready
          ? 'piper'
          : 'webspeech';
    this.emit({ preferredBackend: backend, activeBackend });
  }

  async setPiperVoice(voiceId: PiperVoiceId): Promise<void> {
    const cachedVoices = await this.piper.getStoredVoices();
    const ready = cachedVoices.includes(voiceId);
    this.emit({
      voiceId,
      activeBackend:
        this.state.preferredBackend === 'silent'
          ? 'silent'
          : this.state.preferredBackend === 'piper' && ready
            ? 'piper'
            : 'webspeech',
      download: {
        status: ready ? 'ready' : 'idle',
        progress: ready ? 100 : 0,
        voiceId,
        cachedVoices,
      },
    });
  }

  setRate(rate: number): void {
    const clamped = Math.min(1.35, Math.max(0.8, Number(rate.toFixed(2))));
    this.emit({ rate: clamped });
    if (this.activeAudio) {
      this.activeAudio.playbackRate = clamped;
    }
  }

  setAmbienceMood(mood: AmbienceMood): void {
    this.ambience.setMood(mood);
  }

  setAmbienceVolume(volume: number): void {
    const clamped = Math.min(1, Math.max(0, volume));
    this.ambience.setVolume(clamped);
    this.emit({ ambienceVolume: clamped });
  }

  setSfxEnabled(enabled: boolean): void {
    this.emit({ sfxEnabled: enabled });
  }

  setMuted(muted: boolean): void {
    this.ambience.setMuted(muted);
    if (muted) {
      this.stopSpeech();
    }
    this.emit({ muted });
  }

  playSfx(kind: SfxKind): void {
    if (!this.state.sfxEnabled || this.state.muted) return;
    this.ambience.playSfx(kind);
  }

  prefetch(text: string): void {
    if (!text.trim()) return;
    const canUsePiper =
      this.state.preferredBackend === 'piper' &&
      this.state.download.cachedVoices.includes(this.state.voiceId);
    if (!canUsePiper) return;
    void this.piper.synthesize(text, this.state.voiceId).catch(() => undefined);
  }

  async speak(text: string, options: SpeakOptions = {}): Promise<void> {
    const cleanText = text.trim();
    if (!cleanText) return;

    this.emit({ lastText: cleanText });

    if (options.sfxBefore && this.state.sfxEnabled && !this.state.muted) {
      this.ambience.playSfx(options.sfxBefore);
    }

    if (options.prefetchNextText) {
      this.prefetch(options.prefetchNextText);
    }

    if (this.state.muted || this.state.preferredBackend === 'silent') {
      return;
    }

    if (options.interrupt !== false) {
      this.stopSpeech();
    }

    this.queue.push({ text: cleanText, options });
    if (!this.processingQueue) {
      await this.drainQueue();
    }
  }

  async repeatLast(): Promise<void> {
    if (!this.state.lastText) return;
    await this.speak(this.state.lastText, { interrupt: true });
  }

  stopSpeech(): void {
    this.playbackGeneration += 1;
    this.queue = [];
    this.webSpeech.stop();

    if (this.activeAudio) {
      try {
        this.activeAudio.pause();
        this.activeAudio.src = '';
      } catch {
        // ignore
      }
      this.activeAudio = null;
    }
    if (this.activeAudioUrl) {
      try {
        URL.revokeObjectURL(this.activeAudioUrl);
      } catch {
        // ignore
      }
      this.activeAudioUrl = null;
    }

    this.ambience.setDucking(false);
    this.emit({ isSpeaking: false, currentText: '' });
  }

  private async drainQueue(): Promise<void> {
    this.processingQueue = true;
    try {
      while (this.queue.length > 0) {
        const item = this.queue.shift()!;
        const generation = this.playbackGeneration;
        await this.playSingleSpeech(item.text, generation);
      }
    } finally {
      this.processingQueue = false;
      this.ambience.setDucking(false);
      this.emit({ isSpeaking: false, currentText: '' });
    }
  }

  private async playSingleSpeech(text: string, generation: number): Promise<void> {
    if (generation !== this.playbackGeneration || this.state.muted) return;

    this.ambience.setDucking(true);
    this.emit({ isSpeaking: true, currentText: text });

    const shouldTryPiper =
      this.state.preferredBackend === 'piper' &&
      this.state.download.cachedVoices.includes(this.state.voiceId);

    if (shouldTryPiper) {
      try {
        this.emit({ activeBackend: 'piper' });
        const wavBlob = await this.piper.synthesize(text, this.state.voiceId);
        if (generation !== this.playbackGeneration) return;
        await this.playBlobAudio(wavBlob, generation);
        return;
      } catch {
        // Fallback automático para Web Speech caso Piper falhe ou memória limite
        if (generation !== this.playbackGeneration) return;
      }
    }

    this.emit({ activeBackend: 'webspeech' });
    await this.webSpeech.speak(text, this.state.rate);
  }

  private playBlobAudio(wavBlob: Blob, generation: number): Promise<void> {
    return new Promise((resolve, reject) => {
      if (typeof Audio === 'undefined' || typeof URL.createObjectURL !== 'function') {
        resolve();
        return;
      }

      const url = URL.createObjectURL(wavBlob);
      const audio = new Audio(url);
      audio.playbackRate = this.state.rate;
      this.activeAudio = audio;
      this.activeAudioUrl = url;

      let settled = false;
      const cleanup = () => {
        if (settled) return;
        settled = true;
        if (this.activeAudio === audio) this.activeAudio = null;
        if (this.activeAudioUrl === url) this.activeAudioUrl = null;
        try {
          URL.revokeObjectURL(url);
        } catch {
          // ignore
        }
      };

      audio.onended = () => {
        cleanup();
        resolve();
      };
      audio.onerror = () => {
        cleanup();
        reject(new Error('Falha ao reproduzir áudio sintetizado.'));
      };

      if (generation !== this.playbackGeneration) {
        cleanup();
        resolve();
        return;
      }

      const playResult = audio.play();
      if (playResult && typeof playResult.catch === 'function') {
        playResult.catch((err) => {
          cleanup();
          reject(err);
        });
      }
    });
  }
}

let sharedController: NarratorController | null = null;

export function getSharedNarratorController(): NarratorController {
  if (!sharedController) {
    sharedController = new NarratorController();
  }
  return sharedController;
}
