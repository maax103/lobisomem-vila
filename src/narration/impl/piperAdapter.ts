import type { PiperVoiceId } from '../api/types';

type PiperModule = typeof import('@mintplex-labs/piper-tts-web');

const MAX_MEMORY_CLIPS = 45;

export class PiperTtsAdapter {
  private modulePromise: Promise<PiperModule> | null = null;
  private clipCache = new Map<string, Blob>();
  private pendingSynthesis = new Map<string, Promise<Blob>>();
  private synthesisQueue: Promise<void> = Promise.resolve();
  private loadedVoiceId: PiperVoiceId | null = null;

  private async loadModule(): Promise<PiperModule> {
    if (!this.modulePromise) {
      this.modulePromise = import('@mintplex-labs/piper-tts-web');
    }
    return this.modulePromise;
  }

  async getStoredVoices(): Promise<PiperVoiceId[]> {
    try {
      const tts = await this.loadModule();
      const stored = await tts.stored();
      return stored.filter(
        (id): id is PiperVoiceId => id === 'pt_BR-faber-medium' || id === 'pt_BR-edresson-low',
      );
    } catch {
      return [];
    }
  }

  async downloadVoice(
    voiceId: PiperVoiceId,
    onProgress?: (percent: number) => void,
  ): Promise<void> {
    const tts = await this.loadModule();
    await tts.download(voiceId, (progress) => {
      if (onProgress && progress.total > 0) {
        const pct = Math.min(100, Math.max(0, Math.round((progress.loaded / progress.total) * 100)));
        onProgress(pct);
      }
    });
  }

  async removeVoice(voiceId: PiperVoiceId): Promise<void> {
    const tts = await this.loadModule();
    await tts.remove(voiceId);
    for (const key of Array.from(this.clipCache.keys())) {
      if (key.startsWith(`${voiceId}::`)) {
        this.clipCache.delete(key);
      }
    }
  }

  async synthesize(text: string, voiceId: PiperVoiceId): Promise<Blob> {
    const cleanText = text.trim();
    const cacheKey = `${voiceId}::${cleanText}`;
    const cached = this.clipCache.get(cacheKey);
    if (cached) {
      // Atualiza ordem LRU
      this.clipCache.delete(cacheKey);
      this.clipCache.set(cacheKey, cached);
      return cached;
    }

    const inflight = this.pendingSynthesis.get(cacheKey);
    if (inflight) {
      return inflight;
    }

    const job = new Promise<Blob>((resolve, reject) => {
      const task = this.synthesisQueue.then(async () => {
        const tts = await this.loadModule();
        if (this.loadedVoiceId !== null && this.loadedVoiceId !== voiceId) {
          const sessionCtor = (tts as unknown as { TtsSession?: { _instance?: unknown } })
            .TtsSession;
          if (sessionCtor && '_instance' in sessionCtor) {
            sessionCtor._instance = null;
          }
        }
        const wavBlob = await tts.predict({
          text: cleanText,
          voiceId,
        });
        this.loadedVoiceId = voiceId;

        if (this.clipCache.size >= MAX_MEMORY_CLIPS) {
          const oldestKey = this.clipCache.keys().next().value;
          if (oldestKey) {
            this.clipCache.delete(oldestKey);
          }
        }
        this.clipCache.set(cacheKey, wavBlob);
        return wavBlob;
      });

      this.synthesisQueue = task.then(
        () => undefined,
        () => undefined,
      );

      task.then(resolve, reject);
    });

    this.pendingSynthesis.set(cacheKey, job);
    try {
      return await job;
    } finally {
      this.pendingSynthesis.delete(cacheKey);
    }
  }
}
