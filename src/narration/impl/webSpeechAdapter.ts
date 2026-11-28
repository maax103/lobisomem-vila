export class WebSpeechAdapter {
  private activeUtterances = new Set<SpeechSynthesisUtterance>();

  isSupported(): boolean {
    return (
      typeof window !== 'undefined' &&
      'speechSynthesis' in window &&
      typeof SpeechSynthesisUtterance !== 'undefined'
    );
  }

  private pickPortugueseVoice(): SpeechSynthesisVoice | null {
    if (!this.isSupported()) return null;
    try {
      const voices = window.speechSynthesis.getVoices();
      const ptBr = voices.filter((v) => v.lang.toLowerCase().replace('_', '-').startsWith('pt-br'));
      if (ptBr.length > 0) {
        return (
          ptBr.find((v) => /google|luciana|francisca|daniel|natural/i.test(v.name)) ?? ptBr[0]!
        );
      }
      return voices.find((v) => v.lang.toLowerCase().startsWith('pt')) ?? null;
    } catch {
      return null;
    }
  }

  speak(text: string, rate = 1.0): Promise<void> {
    if (!this.isSupported()) {
      return Promise.resolve();
    }

    return new Promise((resolve) => {
      try {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = 'pt-BR';
        utterance.rate = Math.min(1.4, Math.max(0.75, rate));
        utterance.pitch = 0.96;

        const voice = this.pickPortugueseVoice();
        if (voice) {
          utterance.voice = voice;
        }

        let settled = false;
        const finish = () => {
          if (settled) return;
          settled = true;
          this.activeUtterances.delete(utterance);
          clearTimeout(safetyTimer);
          resolve();
        };

        // Timeout de segurança para browsers mobile que falham no onend
        const safetyMs = Math.max(4500, text.length * 110);
        const safetyTimer = setTimeout(finish, safetyMs);

        utterance.onend = finish;
        utterance.onerror = finish;
        this.activeUtterances.add(utterance);
        window.speechSynthesis.speak(utterance);
      } catch {
        resolve();
      }
    });
  }

  stop(): void {
    if (!this.isSupported()) return;
    try {
      this.activeUtterances.clear();
      window.speechSynthesis.cancel();
    } catch {
      // ignora erro de teardown
    }
  }
}
