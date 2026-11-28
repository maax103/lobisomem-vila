import { describe, expect, it, vi } from 'vitest';
import { NarratorController } from '../../src/narration/impl/narratorController';
import {
  buildDawnSpeech,
  buildNightStepSpeech,
  buildVictorySpeech,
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
});
