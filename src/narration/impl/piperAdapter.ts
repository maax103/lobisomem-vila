import type { PiperVoiceId } from '../api/types';

type PiperModule = typeof import('@mintplex-labs/piper-tts-web');

const MAX_MEMORY_CLIPS = 45;

export const PIPER_VOICE_MAX_SYMBOL_ID: Record<PiperVoiceId, number> = {
  'pt_BR-edresson-low': 129,
  'pt_BR-faber-medium': 255,
};

export interface OrtTensorLike {
  data?: Iterable<number | bigint>;
}

export interface OrtTensorConstructor {
  new (type: 'int64', data: readonly number[], dims?: readonly number[]): OrtTensorLike;
}

export interface OrtSessionLike {
  run: (
    feeds: Record<string, OrtTensorLike | unknown>,
    ...rest: unknown[]
  ) => Promise<unknown>;
}

interface OrtInferenceSessionNamespace {
  create?: (...args: unknown[]) => Promise<OrtSessionLike>;
}

interface OrtNamespaceLike {
  InferenceSession?: OrtInferenceSessionNamespace;
  Tensor?: OrtTensorConstructor;
  default?: {
    InferenceSession?: OrtInferenceSessionNamespace;
    Tensor?: OrtTensorConstructor;
  };
}

let activeMaxSymbolId = PIPER_VOICE_MAX_SYMBOL_ID['pt_BR-faber-medium'];
const patchedInferenceSessions = new WeakSet<OrtInferenceSessionNamespace>();

/**
 * Remove IDs de fonemas fora da tabela da voz ativa (ex.: diacriticos nasais >= 130 no edresson-low).
 */
export function sanitizePiperPhonemeIds(
  rawIds: Iterable<number | bigint>,
  maxSymbolId: number,
): number[] {
  const result: number[] = [];
  let skipNextZero = false;

  for (const raw of rawIds) {
    const id = Number(raw);
    if (!Number.isInteger(id) || id < 0 || id > maxSymbolId) {
      skipNextZero = true;
      continue;
    }
    if (id === 0 && skipNextZero) {
      skipNextZero = false;
      continue;
    }
    skipNextZero = false;
    result.push(id);
  }

  return result.length > 0 ? result : [1, 0, 2];
}

export function wrapOrtSessionForPiper<T extends OrtSessionLike>(
  session: T,
  TensorCtor: OrtTensorConstructor,
  getMaxSymbolId: () => number,
): T {
  const origRun = session.run;
  const wrappedRun: OrtSessionLike['run'] = (feeds, ...rest) => {
    const input = feeds?.input as OrtTensorLike | undefined;
    const rawData = input?.data;
    if (rawData && typeof rawData[Symbol.iterator] === 'function' && 'input_lengths' in feeds) {
      const maxId = getMaxSymbolId();
      const rawArray = Array.from(rawData, Number);
      const hasOutOfBounds = rawArray.some((id) => !Number.isInteger(id) || id < 0 || id > maxId);
      if (hasOutOfBounds) {
        const cleanIds = sanitizePiperPhonemeIds(rawArray, maxId);
        const sanitizedFeeds = {
          ...feeds,
          input: new TensorCtor('int64', cleanIds, [1, cleanIds.length]),
          input_lengths: new TensorCtor('int64', [cleanIds.length]),
        };
        return origRun.call(session, sanitizedFeeds, ...rest);
      }
    }
    return origRun.call(session, feeds, ...rest);
  };

  Object.defineProperty(session, 'run', {
    value: wrappedRun,
    configurable: true,
    writable: true,
  });
  return session;
}

async function ensureOrtSanitizer(): Promise<void> {
  try {
    const ortModule = (await import('onnxruntime-web/wasm')) as unknown as OrtNamespaceLike;
    const ort = ortModule.default ?? ortModule;
    const inferenceSession = ort.InferenceSession;
    const TensorCtor = ort.Tensor;
    if (
      !inferenceSession ||
      typeof inferenceSession.create !== 'function' ||
      !TensorCtor ||
      patchedInferenceSessions.has(inferenceSession)
    ) {
      return;
    }
    const origCreate = inferenceSession.create;
    patchedInferenceSessions.add(inferenceSession);
    inferenceSession.create = async (...args: unknown[]) => {
      const session = await origCreate.apply(inferenceSession, args);
      return wrapOrtSessionForPiper(session, TensorCtor, () => activeMaxSymbolId);
    };
  } catch {
    // ignora em ambientes de teste sem runtime WASM
  }
}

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
        activeMaxSymbolId = PIPER_VOICE_MAX_SYMBOL_ID[voiceId];
        await ensureOrtSanitizer();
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
