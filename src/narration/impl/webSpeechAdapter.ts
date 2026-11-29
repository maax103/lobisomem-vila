export interface WebSpeechResult {
  ok: boolean;
  started: boolean;
  errorCode?: string;
  errorMessage?: string;
}

export interface WebSpeechSpeakOptions {
  skipCancel?: boolean;
  omitVoice?: boolean;
  startTimeoutMs?: number;
}

function mapWebSpeechError(code: string): string {
  switch (code) {
    case 'not-allowed':
      return 'Permissão de áudio bloqueada pelo navegador. Toque novamente na tela para liberar o som ou use a IA Neural offline.';
    case 'language-unavailable':
    case 'voice-unavailable':
      return 'Nenhuma voz em português (Brasil) disponível neste aparelho. No iPhone, ative em Ajustes > Acessibilidade > Conteúdo Falado > Vozes, ou use a IA Neural offline.';
    case 'synthesis-failed':
    case 'synthesis-unavailable':
    case 'audio-busy':
    case 'audio-hardware':
      return 'O sintetizador de voz do sistema falhou ou está ocupado. Verifique se o iPhone não está no silencioso ou use a IA Neural offline.';
    default:
      return `Falha na voz nativa do navegador (${code || 'erro desconhecido'}). Você pode usar a IA Neural offline logo abaixo.`;
  }
}

export class WebSpeechAdapter {
  private activeUtterances = new Set<SpeechSynthesisUtterance>();
  private cachedVoices: SpeechSynthesisVoice[] = [];
  private cancelledUtterances = new WeakSet<SpeechSynthesisUtterance>();
  private voicesListenerBound = false;
  private speakGeneration = 0;

  isSupported(): boolean {
    return (
      typeof window !== 'undefined' &&
      'speechSynthesis' in window &&
      typeof SpeechSynthesisUtterance !== 'undefined'
    );
  }

  private readAvailableVoices(): SpeechSynthesisVoice[] {
    if (!this.isSupported()) return [];
    try {
      const voices = window.speechSynthesis.getVoices?.() ?? [];
      if (voices.length > 0) {
        this.cachedVoices = voices;
        return voices;
      }
      return this.cachedVoices;
    } catch {
      return this.cachedVoices;
    }
  }

  primeVoices(): void {
    if (!this.isSupported()) return;
    try {
      const synth = window.speechSynthesis;
      this.readAvailableVoices();
      if (!this.voicesListenerBound && typeof synth.addEventListener === 'function') {
        this.voicesListenerBound = true;
        synth.addEventListener('voiceschanged', () => {
          this.readAvailableVoices();
        });
      }
    } catch {
      // ignora erro de inicialização de vozes
    }
  }

  getDiagnostics(): { supported: boolean; ptVoiceCount: number } {
    if (!this.isSupported()) {
      return { supported: false, ptVoiceCount: 0 };
    }
    const voices = this.readAvailableVoices();
    const ptVoiceCount = voices.filter((v) =>
      v.lang.toLowerCase().replace('_', '-').startsWith('pt'),
    ).length;
    return { supported: true, ptVoiceCount };
  }

  private pickPreferredFromPool(pool: SpeechSynthesisVoice[]): SpeechSynthesisVoice | null {
    if (pool.length === 0) return null;
    return (
      pool.find((v) => /luciana|felipe|google|francisca|daniel|natural/i.test(v.name)) ??
      pool.find((v) => v.default) ??
      pool[0] ??
      null
    );
  }

  private pickPortugueseVoice(): SpeechSynthesisVoice | null {
    const voices = this.readAvailableVoices();
    if (voices.length === 0) return null;

    const ptBr = voices.filter((v) => v.lang.toLowerCase().replace('_', '-').startsWith('pt-br'));
    const localPtBr = ptBr.filter((v) => v.localService !== false);
    const chosenPtBr =
      this.pickPreferredFromPool(localPtBr) ?? this.pickPreferredFromPool(ptBr);
    if (chosenPtBr) return chosenPtBr;

    const ptAny = voices.filter((v) => v.lang.toLowerCase().replace('_', '-').startsWith('pt'));
    const localPtAny = ptAny.filter((v) => v.localService !== false);
    return localPtAny[0] ?? ptAny[0] ?? null;
  }

  speak(
    text: string,
    rate = 1.0,
    options: WebSpeechSpeakOptions = {},
  ): Promise<WebSpeechResult> {
    if (!this.isSupported()) {
      return Promise.resolve({
        ok: false,
        started: false,
        errorCode: 'unsupported',
        errorMessage: 'Este navegador não suporta Voz Nativa. Use a opção IA Neural offline.',
      });
    }

    const currentGen = this.speakGeneration;

    return new Promise((resolve) => {
      let startTimer: ReturnType<typeof setTimeout> | undefined;
      let safetyTimer: ReturnType<typeof setTimeout> | undefined;

      try {
        const synth = window.speechSynthesis;

        // No iOS Safari, chamar cancel() com o motor ocioso pode engasgar falas iniciadas em toque
        if (!options.skipCancel && (synth.speaking || synth.pending)) {
          for (const active of this.activeUtterances) {
            this.cancelledUtterances.add(active);
          }
          synth.cancel();
        }
        if (synth.paused) {
          synth.resume?.();
        }

        const utterance = new SpeechSynthesisUtterance(text);
        utterance.rate = Math.min(1.4, Math.max(0.75, rate));
        utterance.pitch = 1.0;
        utterance.volume = 1.0;

        const voice = options.omitVoice ? null : this.pickPortugueseVoice();
        if (voice) {
          utterance.voice = voice;
          utterance.lang = voice.lang || 'pt-BR';
        } else {
          utterance.lang = 'pt-BR';
        }

        let settled = false;
        let started = false;

        const cleanup = () => {
          this.activeUtterances.delete(utterance);
          if (startTimer !== undefined) clearTimeout(startTimer);
          if (safetyTimer !== undefined) clearTimeout(safetyTimer);
        };

        const finish = (result: WebSpeechResult) => {
          if (settled) return;
          settled = true;
          cleanup();
          resolve(result);
        };

        const startTimeoutMs = options.startTimeoutMs ?? 2200;
        startTimer = setTimeout(() => {
          if (settled || started) return;
          if (currentGen !== this.speakGeneration) {
            finish({ ok: true, started: false, errorCode: 'canceled' });
            return;
          }
          settled = true;
          this.cancelledUtterances.add(utterance);
          cleanup();

          if (synth.speaking || synth.pending) {
            try {
              synth.cancel();
            } catch {
              // ignore
            }
          }

          if (!options.omitVoice && voice) {
            void this.speak(text, rate, {
              skipCancel: true,
              omitVoice: true,
              startTimeoutMs: 1800,
            }).then(resolve);
            return;
          }

          resolve({
            ok: false,
            started: false,
            errorCode: 'timeout-no-start',
            errorMessage:
              'A voz nativa não iniciou neste aparelho. No iPhone, desative o modo silencioso lateral e verifique Ajustes > Acessibilidade > Conteúdo Falado > Vozes > Português (Brasil), ou use a IA Neural offline.',
          });
        }, startTimeoutMs);

        // Timeout de segurança para browsers mobile que falham no onend após iniciar
        const safetyMs = Math.max(5500, text.length * 130);
        safetyTimer = setTimeout(() => finish({ ok: true, started }), safetyMs);

        utterance.onstart = () => {
          started = true;
          if (startTimer !== undefined) clearTimeout(startTimer);
        };
        utterance.onend = () => finish({ ok: true, started: true });
        utterance.onerror = (event) => {
          const code = (event as SpeechSynthesisErrorEvent | undefined)?.error ?? 'unknown';
          if (
            this.cancelledUtterances.has(utterance) &&
            (code === 'canceled' || code === 'interrupted')
          ) {
            finish({ ok: true, started, errorCode: code });
            return;
          }
          finish({
            ok: false,
            started,
            errorCode: code,
            errorMessage: mapWebSpeechError(code),
          });
        };

        this.activeUtterances.add(utterance);
        synth.speak(utterance);
      } catch {
        if (startTimer !== undefined) clearTimeout(startTimer);
        if (safetyTimer !== undefined) clearTimeout(safetyTimer);
        resolve({
          ok: false,
          started: false,
          errorCode: 'exception',
          errorMessage: 'Não foi possível acionar a voz nativa neste aparelho.',
        });
      }
    });
  }

  stop(): void {
    this.speakGeneration += 1;
    if (!this.isSupported()) return;
    try {
      const synth = window.speechSynthesis;
      for (const active of this.activeUtterances) {
        this.cancelledUtterances.add(active);
      }
      this.activeUtterances.clear();
      if (synth.speaking || synth.pending) {
        synth.cancel();
      }
    } catch {
      // ignora erro de teardown
    }
  }
}
