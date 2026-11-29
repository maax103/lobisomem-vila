import type { PiperVoiceId, PiperVoiceMeta } from '../api/types';

type PiperModule = typeof import('@mintplex-labs/piper-tts-web');

const MAX_MEMORY_CLIPS = 45;
const DIFFUSION_HF_BASE = 'https://huggingface.co/diffusionstudio/piper-voices/resolve/main';
const RHASSPY_HF_BASE = 'https://huggingface.co/rhasspy/piper-voices/resolve/main';

export const PIPER_VOICE_CATALOG: readonly PiperVoiceMeta[] = [
  {
    id: 'pt_BR-faber-medium',
    title: 'Faber Natural',
    accentLabel: 'PT-BR',
    description: 'Voz clássica e equilibrada para conduzir a noite e o amanhecer.',
    sizeLabel: '~60 MB',
    recommended: true,
  },
  {
    id: 'pt_BR-cadu-medium',
    title: 'Cadu Grave',
    accentLabel: 'PT-BR',
    description: 'Timbre firme e expressivo, ótimo para clima de suspense.',
    sizeLabel: '~60 MB',
  },
  {
    id: 'pt_BR-jeff-medium',
    title: 'Jeff Firme',
    accentLabel: 'PT-BR',
    description: 'Locução clara e direta para rodas animadas com bastante conversa.',
    sizeLabel: '~60 MB',
  },
  {
    id: 'pt_BR-edresson-low',
    title: 'Edresson Leve',
    accentLabel: 'PT-BR',
    description: 'Download rápido e baixo uso de memória RAM para celulares antigos.',
    sizeLabel: '~28 MB',
  },
  {
    id: 'pt_PT-tugão-medium',
    title: 'Tugão Europeu',
    accentLabel: 'PT-PT',
    description: 'Sotaque de Portugal dramático para dar clima teatral às partidas.',
    sizeLabel: '~60 MB',
  },
] as const;

export const PIPER_VOICE_IDS: readonly PiperVoiceId[] = PIPER_VOICE_CATALOG.map((v) => v.id);

const PIPER_VOICE_SET = new Set<string>(PIPER_VOICE_IDS);

const EXTRA_PATH_MAP: Partial<Record<PiperVoiceId, string>> = {
  'pt_BR-cadu-medium': 'pt/pt_BR/cadu/medium/pt_BR-cadu-medium.onnx',
  'pt_BR-jeff-medium': 'pt/pt_BR/jeff/medium/pt_BR-jeff-medium.onnx',
};

const VOICE_REMOTE_URLS: Record<PiperVoiceId, { modelUrl: string; configUrl: string }> = {
  'pt_BR-faber-medium': {
    modelUrl: `${DIFFUSION_HF_BASE}/pt/pt_BR/faber/medium/pt_BR-faber-medium.onnx`,
    configUrl: `${DIFFUSION_HF_BASE}/pt/pt_BR/faber/medium/pt_BR-faber-medium.onnx.json`,
  },
  'pt_BR-cadu-medium': {
    modelUrl: `${RHASSPY_HF_BASE}/pt/pt_BR/cadu/medium/pt_BR-cadu-medium.onnx`,
    configUrl: `${RHASSPY_HF_BASE}/pt/pt_BR/cadu/medium/pt_BR-cadu-medium.onnx.json`,
  },
  'pt_BR-jeff-medium': {
    modelUrl: `${RHASSPY_HF_BASE}/pt/pt_BR/jeff/medium/pt_BR-jeff-medium.onnx`,
    configUrl: `${RHASSPY_HF_BASE}/pt/pt_BR/jeff/medium/pt_BR-jeff-medium.onnx.json`,
  },
  'pt_BR-edresson-low': {
    modelUrl: `${DIFFUSION_HF_BASE}/pt/pt_BR/edresson/low/pt_BR-edresson-low.onnx`,
    configUrl: `${DIFFUSION_HF_BASE}/pt/pt_BR/edresson/low/pt_BR-edresson-low.onnx.json`,
  },
  'pt_PT-tugão-medium': {
    modelUrl: `${DIFFUSION_HF_BASE}/pt/pt_PT/tug%C3%A3o/medium/pt_PT-tug%C3%A3o-medium.onnx`,
    configUrl: `${DIFFUSION_HF_BASE}/pt/pt_PT/tug%C3%A3o/medium/pt_PT-tug%C3%A3o-medium.onnx.json`,
  },
};

export const PIPER_VOICE_MAX_SYMBOL_ID: Record<PiperVoiceId, number> = {
  'pt_BR-edresson-low': 129,
  'pt_BR-faber-medium': 255,
  'pt_BR-cadu-medium': 255,
  'pt_BR-jeff-medium': 255,
  'pt_PT-tugão-medium': 255,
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

interface OpfsFileHandleLike {
  createWritable: () => Promise<{
    write: (data: Blob) => Promise<void>;
    close: () => Promise<void>;
  }>;
  remove?: () => Promise<void>;
}

interface OpfsDirectoryLike {
  keys: () => AsyncIterable<string>;
  getFileHandle: (name: string, options?: { create?: boolean }) => Promise<OpfsFileHandleLike>;
  removeEntry?: (name: string, options?: { recursive?: boolean }) => Promise<void>;
  getDirectoryHandle?: (
    name: string,
    options?: { create?: boolean },
  ) => Promise<OpfsDirectoryLike>;
  remove?: (options?: { recursive?: boolean }) => Promise<void>;
}

let activeMaxSymbolId = PIPER_VOICE_MAX_SYMBOL_ID['pt_BR-faber-medium'];
const patchedInferenceSessions = new WeakSet<OrtInferenceSessionNamespace>();

export function isSupportedPiperVoiceId(value: string): value is PiperVoiceId {
  return PIPER_VOICE_SET.has(value);
}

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

function hasOpfsSupport(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    typeof navigator.storage?.getDirectory === 'function'
  );
}

async function getPiperOpfsDir(create: boolean): Promise<OpfsDirectoryLike | null> {
  if (!hasOpfsSupport()) return null;
  try {
    const root = (await navigator.storage.getDirectory()) as unknown as OpfsDirectoryLike;
    if (typeof root.getDirectoryHandle !== 'function') return null;
    return await root.getDirectoryHandle('piper', { create });
  } catch {
    return null;
  }
}

function decodeEntryName(name: string): string {
  try {
    return decodeURIComponent(name);
  } catch {
    return name;
  }
}

async function fetchBlobWithProgress(
  url: string,
  onProgress?: (percent: number) => void,
): Promise<Blob> {
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Falha ao baixar arquivo da voz (HTTP ${res.status}).`);
  }
  const reader = res.body?.getReader();
  const total = Number(res.headers.get('Content-Length') ?? 0);
  if (!reader) {
    const blob = await res.blob();
    onProgress?.(100);
    return blob;
  }
  let loaded = 0;
  const chunks: Uint8Array[] = [];
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      chunks.push(value);
      loaded += value.length;
      if (onProgress && total > 0) {
        onProgress(Math.min(100, Math.max(0, Math.round((loaded / total) * 100))));
      }
    }
  }
  const buffers = chunks.map((chunk) =>
    chunk.buffer.slice(chunk.byteOffset, chunk.byteOffset + chunk.byteLength) as ArrayBuffer,
  );
  return new Blob(buffers, { type: res.headers.get('Content-Type') ?? undefined });
}

async function writeOpfsBlob(dir: OpfsDirectoryLike, fileName: string, blob: Blob): Promise<void> {
  const file = await dir.getFileHandle(fileName, { create: true });
  const writable = await file.createWritable();
  await writable.write(blob);
  await writable.close();
}

async function removeSingleOpfsEntry(dir: OpfsDirectoryLike, entryName: string): Promise<void> {
  if (typeof dir.removeEntry === 'function') {
    await dir.removeEntry(entryName);
    return;
  }
  const file = await dir.getFileHandle(entryName);
  if (typeof file.remove === 'function') {
    await file.remove();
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
      this.modulePromise = import('@mintplex-labs/piper-tts-web').then((mod) => {
        const pathMap = (mod as unknown as { PATH_MAP?: Record<string, string> }).PATH_MAP;
        if (pathMap) {
          for (const [voiceId, path] of Object.entries(EXTRA_PATH_MAP)) {
            if (path && !pathMap[voiceId]) {
              pathMap[voiceId] = path;
            }
          }
        }
        return mod;
      });
    }
    return this.modulePromise;
  }

  private resetRuntimeSession(): void {
    this.loadedVoiceId = null;
    if (!this.modulePromise) return;
    void this.modulePromise
      .then((tts) => {
        const sessionCtor = (tts as unknown as { TtsSession?: { _instance?: unknown } })
          .TtsSession;
        if (sessionCtor && '_instance' in sessionCtor) {
          sessionCtor._instance = null;
        }
      })
      .catch(() => undefined);
  }

  async getStoredVoices(): Promise<PiperVoiceId[]> {
    try {
      if (hasOpfsSupport()) {
        const dir = await getPiperOpfsDir(false);
        if (!dir) return [];
        const found = new Set<PiperVoiceId>();
        for await (const entryName of dir.keys()) {
          const decoded = decodeEntryName(entryName);
          if (!decoded.endsWith('.onnx')) continue;
          const voiceId = decoded.slice(0, -'.onnx'.length);
          if (isSupportedPiperVoiceId(voiceId)) {
            found.add(voiceId);
          }
        }
        return PIPER_VOICE_IDS.filter((id) => found.has(id));
      }

      const tts = await this.loadModule();
      const stored = await tts.stored();
      return stored.filter(isSupportedPiperVoiceId);
    } catch {
      return [];
    }
  }

  async downloadVoice(
    voiceId: PiperVoiceId,
    onProgress?: (percent: number) => void,
  ): Promise<void> {
    if (hasOpfsSupport()) {
      const dir = await getPiperOpfsDir(true);
      if (dir) {
        const urls = VOICE_REMOTE_URLS[voiceId];
        const [configBlob, modelBlob] = await Promise.all([
          fetchBlobWithProgress(urls.configUrl),
          fetchBlobWithProgress(urls.modelUrl, onProgress),
        ]);
        await writeOpfsBlob(dir, `${voiceId}.onnx.json`, configBlob);
        await writeOpfsBlob(dir, `${voiceId}.onnx`, modelBlob);
        return;
      }
    }

    const tts = await this.loadModule();
    await tts.download(voiceId, (progress) => {
      if (onProgress && progress.total > 0) {
        const pct = Math.min(100, Math.max(0, Math.round((progress.loaded / progress.total) * 100)));
        onProgress(pct);
      }
    });
  }

  async removeVoice(voiceId: PiperVoiceId): Promise<void> {
    for (const key of Array.from(this.clipCache.keys())) {
      if (key.startsWith(`${voiceId}::`)) {
        this.clipCache.delete(key);
      }
    }
    this.resetRuntimeSession();

    if (hasOpfsSupport()) {
      const dir = await getPiperOpfsDir(false);
      if (!dir) return;
      const encodedId = encodeURIComponent(voiceId);
      const targets = new Set([
        `${voiceId}.onnx`,
        `${voiceId}.onnx.json`,
        `${encodedId}.onnx`,
        `${encodedId}.onnx.json`,
      ]);
      const entriesToRemove: string[] = [];
      for await (const entryName of dir.keys()) {
        if (targets.has(entryName) || targets.has(decodeEntryName(entryName))) {
          entriesToRemove.push(entryName);
        }
      }
      for (const entryName of entriesToRemove) {
        await removeSingleOpfsEntry(dir, entryName);
      }
      return;
    }

    const tts = await this.loadModule();
    await tts.remove(voiceId);
  }

  async removeAllVoices(): Promise<void> {
    this.clipCache.clear();
    this.resetRuntimeSession();

    if (hasOpfsSupport()) {
      const root = (await navigator.storage.getDirectory()) as unknown as OpfsDirectoryLike;
      if (typeof root.removeEntry === 'function') {
        try {
          await root.removeEntry('piper', { recursive: true });
          return;
        } catch (err) {
          if ((err as { name?: string })?.name === 'NotFoundError') {
            return;
          }
          // Fallback: remove entrada por entrada dentro do diretório piper
        }
      }
      const dir = await getPiperOpfsDir(false);
      if (!dir) return;
      const entries: string[] = [];
      for await (const entryName of dir.keys()) {
        entries.push(entryName);
      }
      for (const entryName of entries) {
        await removeSingleOpfsEntry(dir, entryName);
      }
      return;
    }

    const tts = await this.loadModule();
    const cached = await this.getStoredVoices();
    for (const id of cached) {
      await tts.remove(id);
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
