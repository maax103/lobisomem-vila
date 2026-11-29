import { describe, expect, it, vi } from 'vitest';
import { NarratorController } from '../../src/narration/impl/narratorController';
import {
  buildDawnSpeech,
  buildNightIntroSpeech,
  buildNightStepSpeech,
  buildPassTurnSpeech,
  buildVictorySpeech,
  buildVoteEliminationSpeech,
} from '../../src/narration/impl/scriptBuilder';
import { AmbienceEngine } from '../../src/narration/impl/ambienceEngine';
import { PiperTtsAdapter } from '../../src/narration/impl/piperAdapter';
import { WebSpeechAdapter } from '../../src/narration/impl/webSpeechAdapter';

describe('Roteiros PT-BR e controlador do Narrador', () => {
  it('gera falas naturais com os nomes reais dos jogadores ao amanhecer', () => {
    const peaceful = buildDawnSpeech({
      round: 1,
      victimNames: [],
      savedFromAttack: true,
      elderSurvived: false,
    });
    expect(peaceful).toContain('salvo a tempo');

    const doubleLoss = buildDawnSpeech({
      round: 2,
      victimNames: ['Ana', 'Bruno'],
      savedFromAttack: false,
      elderSurvived: false,
    });
    expect(doubleLoss).toContain('Ana e Bruno');

    expect(buildNightStepSpeech({ step: 'guardiao', round: 2 })).toContain('diferente');
    expect(buildVictorySpeech({ winnerTitle: 'Vitória da Vila!', reason: 'Todos os lobos caíram.' })).toContain(
      'Vitória da Vila!',
    );

    const openNight1 = buildNightIntroSpeech(1, 'passar_celular');
    expect(openNight1).toContain('Ninguém precisa fechar os olhos');
    expect(openNight1).toContain('descobrir sua carta');
    expect(openNight1).toContain('primeira ação');

    const openNight2 = buildNightIntroSpeech(2, 'passar_celular');
    expect(openNight2).toContain('olhos abertos');

    expect(buildPassTurnSpeech('Ana', true)).toContain('passe o celular para Ana');
    expect(buildPassTurnSpeech('Bruno', false)).toBe('Passe o celular para Bruno.');

    const secretVoteSpeech = buildVoteEliminationSpeech({ eliminatedName: 'Ana' });
    expect(secretVoteSpeech).toContain('permanece em segredo');
    expect(secretVoteSpeech).not.toContain('papel revelado');

    const revealedVoteSpeech = buildVoteEliminationSpeech({
      eliminatedName: 'Ana',
      roleName: 'Lobisomem',
    });
    expect(revealedVoteSpeech).toContain('Lobisomem');

    const openDawn = buildDawnSpeech({
      round: 1,
      victimNames: ['Diego'],
      savedFromAttack: false,
      elderSurvived: false,
      mode: 'passar_celular',
      convertedToWolf: true,
      spyCaught: true,
    });
    expect(openDawn).not.toContain('abrir os olhos');
    expect(openDawn).toContain('turnos secretos');
    expect(openDawn).toContain('novo aliado');
    expect(openDawn).toContain('espiar');
  });

  it('usa Piper quando baixado e cai para WebSpeech em fallback quando falha', async () => {
    const fakePiper = {
      getStoredVoices: vi.fn().mockResolvedValue([]),
      downloadVoice: vi.fn(async (_id, onProg?: (n: number) => void) => {
        onProg?.(50);
        onProg?.(100);
      }),
      removeVoice: vi.fn().mockResolvedValue(undefined),
      synthesize: vi.fn().mockRejectedValue(new Error('Falha simulada no WASM')),
    } as unknown as PiperTtsAdapter;

    const fakeWebSpeech = {
      isSupported: () => true,
      speak: vi.fn().mockResolvedValue(undefined),
      stop: vi.fn(),
    } as unknown as WebSpeechAdapter;

    const fakeAmbience = {
      unlock: vi.fn().mockResolvedValue(undefined),
      setMuted: vi.fn(),
      setVolume: vi.fn(),
      setDucking: vi.fn(),
      setMood: vi.fn(),
      playSfx: vi.fn(),
    } as unknown as AmbienceEngine;

    const controller = new NarratorController({
      piper: fakePiper,
      webSpeech: fakeWebSpeech,
      ambience: fakeAmbience,
    });

    await controller.init({ backend: 'piper', voiceId: 'pt_BR-faber-medium' });
    // Sem voz em cache, começa com fallback WebSpeech
    expect(controller.getState().activeBackend).toBe('webspeech');

    await controller.speak('Teste antes do download');
    expect(fakeWebSpeech.speak).toHaveBeenCalledTimes(1);

    // Após baixar voz, ativa Piper e tenta sintetizar; se falhar, cai para WebSpeech sem quebrar
    const ok = await controller.downloadPiperVoice('pt_BR-faber-medium');
    expect(ok).toBe(true);
    expect(controller.getState().download.status).toBe('ready');

    await controller.speak('Teste com fallback automático');
    expect(fakePiper.synthesize).toHaveBeenCalledTimes(1);
    expect(fakeWebSpeech.speak).toHaveBeenCalledTimes(2);

    // Repetir última fala reutiliza o lastText
    await controller.repeatLast();
    expect(controller.getState().lastText).toBe('Teste com fallback automático');
  });

  it('restaura voz Piper salva (inclusive edresson-low), aguarda init e serializa fala antes do prefetch', async () => {
    const order: string[] = [];
    let resolveStored!: (voices: ('pt_BR-faber-medium' | 'pt_BR-edresson-low')[]) => void;
    const fakePiper = {
      getStoredVoices: vi.fn(
        () =>
          new Promise<('pt_BR-faber-medium' | 'pt_BR-edresson-low')[]>((resolve) => {
            resolveStored = resolve;
          }),
      ),
      downloadVoice: vi.fn(),
      removeVoice: vi.fn(),
      synthesize: vi.fn(async (text: string) => {
        order.push(text);
        return new Blob([text], { type: 'audio/wav' });
      }),
    } as unknown as PiperTtsAdapter;

    const fakeWebSpeech = {
      isSupported: () => true,
      primeVoices: vi.fn(),
      getDiagnostics: () => ({ supported: true, ptVoiceCount: 1 }),
      speak: vi.fn().mockResolvedValue({ ok: true, started: true }),
      stop: vi.fn(),
    } as unknown as WebSpeechAdapter;

    const fakeAmbience = {
      unlock: vi.fn().mockResolvedValue(undefined),
      setMuted: vi.fn(),
      setVolume: vi.fn(),
      setDucking: vi.fn(),
      setMood: vi.fn(),
      playSfx: vi.fn(),
      playWavBlob: vi.fn().mockResolvedValue(true),
      stopVoicePlayback: vi.fn(),
      setVoicePlaybackRate: vi.fn(),
      previewVolume: vi.fn(),
      stopPreview: vi.fn(),
    } as unknown as AmbienceEngine;

    const controller = new NarratorController({
      piper: fakePiper,
      webSpeech: fakeWebSpeech,
      ambience: fakeAmbience,
    });

    const initTask = controller.init({
      backend: 'piper',
      piperVoiceId: 'pt_BR-edresson-low',
    } as unknown as Parameters<NarratorController['init']>[0]);

    // speak chamado enquanto init() ainda verifica cache deve aguardar e usar Piper (nunca cair em WebSpeech)
    const speakTask = controller.speak('Fala atual', { prefetchNextText: 'Próxima fala' });
    resolveStored(['pt_BR-edresson-low']);
    await Promise.all([initTask, speakTask]);

    expect(controller.getState().voiceId).toBe('pt_BR-edresson-low');
    expect(controller.getState().activeBackend).toBe('piper');
    expect(order).toEqual(['Fala atual', 'Próxima fala']);
    expect(fakeAmbience.playWavBlob).toHaveBeenCalledTimes(1);
    expect(fakeWebSpeech.speak).not.toHaveBeenCalled();

    controller.previewAmbienceVolume(0.65);
    expect(fakeAmbience.previewVolume).toHaveBeenCalledWith(0.65);
    expect(controller.getState().ambienceVolume).toBe(0.65);
    controller.stopAmbiencePreview();
    expect(fakeAmbience.stopPreview).toHaveBeenCalledTimes(1);
  });

  it('protege WebSpeech contra cancel ocioso no iOS e reporta erro claro em testVoice', async () => {
    const cancelSpy = vi.fn();
    let emitMode: 'ok' | 'error' | 'silence' = 'error';
    const speakSpy = vi.fn((utterance: { onstart?: () => void; onend?: () => void; onerror?: (e: unknown) => void }) => {
      setTimeout(() => {
        if (emitMode === 'error') {
          utterance.onerror?.({ error: 'not-allowed' });
        } else if (emitMode === 'ok') {
          utterance.onstart?.();
          utterance.onend?.();
        }
      }, 0);
    });

    const origSynth = window.speechSynthesis;
    Object.defineProperty(window, 'speechSynthesis', {
      writable: true,
      value: {
        speaking: false,
        pending: false,
        paused: false,
        speak: speakSpy,
        cancel: cancelSpy,
        resume: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        getVoices: vi.fn(() => [
          { name: 'Luciana', lang: 'pt-BR', localService: true, default: true },
        ]),
      },
    });

    try {
      const adapter = new WebSpeechAdapter();
      const errRes = await adapter.speak('Olá vila');
      expect(cancelSpy).not.toHaveBeenCalled();
      expect(errRes.ok).toBe(false);
      expect(errRes.errorCode).toBe('not-allowed');

      // Teste de timeout quando onstart nunca dispara nem há onerror
      emitMode = 'silence';
      const timeoutRes = await adapter.speak('Sem resposta', 1.0, {
        startTimeoutMs: 25,
        omitVoice: true,
      });
      expect(timeoutRes.ok).toBe(false);
      expect(timeoutRes.errorCode).toBe('timeout-no-start');

      const controller = new NarratorController({ webSpeech: adapter });
      await controller.init({ backend: 'silent' });
      const silentRes = await controller.testVoice('Teste');
      expect(silentRes.ok).toBe(false);
      expect(silentRes.errorCode).toBe('silent_mode');

      controller.setBackend('webspeech');
      controller.setMuted(true);
      const mutedRes = await controller.testVoice('Teste');
      expect(mutedRes.ok).toBe(false);
      expect(mutedRes.errorCode).toBe('muted');

      controller.setMuted(false);
      emitMode = 'error';
      const failedVoiceRes = await controller.testVoice('Teste erro');
      expect(failedVoiceRes.ok).toBe(false);
      expect(controller.getState().lastError).toBeTruthy();

      emitMode = 'ok';
      const okRes = await controller.testVoice('Teste funcionando');
      expect(okRes.ok).toBe(true);
      expect(controller.getState().lastError).toBeNull();
    } finally {
      Object.defineProperty(window, 'speechSynthesis', {
        writable: true,
        value: origSynth,
      });
    }
  });
});
