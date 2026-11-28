import { beforeEach, describe, expect, it } from 'vitest';
import {
  appendMatchHistory,
  deleteSavedPhoto,
  deleteSavedPlayer,
  loadAudioPreferences,
  loadLastRosterIds,
  loadMatchHistory,
  loadSavedPhotos,
  loadSavedPlayers,
  saveAudioPreferences,
  saveLastRosterIds,
  savePhotoToGallery,
  upsertSavedPlayers,
} from '../../src/storage/impl/localStorageAdapter';

describe('Persistência local (turma, fotos anteriores e preferências)', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('salva jogadores com emojis e fotos e preserva entre partidas', () => {
    const samplePhoto = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/';
    upsertSavedPlayers(
      [
        { id: 'u1', name: 'Ana', avatar: { kind: 'photo', dataUrl: samplePhoto, bgColor: '#1E293B' } },
        { id: 'u2', name: 'Bruno', avatar: { kind: 'emoji', emoji: '🐺', bgColor: '#312E81' } },
      ],
      true,
    );

    const saved = loadSavedPlayers();
    expect(saved).toHaveLength(2);
    expect(saved.find((p) => p.id === 'u1')?.gamesPlayed).toBe(1);
    expect(saved.find((p) => p.id === 'u1')?.avatar.kind).toBe('photo');

    // A foto é indexada automaticamente na galeria de fotos salvas
    const gallery = loadSavedPhotos();
    expect(gallery).toHaveLength(1);
    expect(gallery[0]?.dataUrl).toBe(samplePhoto);

    // Deduplicação ao salvar a mesma foto novamente
    savePhotoToGallery(samplePhoto, 'Ana Atualizada');
    expect(loadSavedPhotos()).toHaveLength(1);
    expect(loadSavedPhotos()[0]?.label).toBe('Ana Atualizada');

    deleteSavedPhoto(gallery[0]!.id);
    expect(loadSavedPhotos()).toHaveLength(0);

    deleteSavedPlayer('u2');
    expect(loadSavedPlayers().map((p) => p.id)).toEqual(['u1']);
  });

  it('salva última turma, preferências de áudio e histórico de partidas', () => {
    saveLastRosterIds(['u1', 'u2', 'u3']);
    expect(loadLastRosterIds()).toEqual(['u1', 'u2', 'u3']);

    saveAudioPreferences({
      backend: 'webspeech',
      piperVoiceId: 'pt_BR-edresson-low',
      rate: 1.15,
      ambienceVolume: 0.5,
      sfxEnabled: false,
    });
    expect(loadAudioPreferences()).toEqual({
      backend: 'webspeech',
      piperVoiceId: 'pt_BR-edresson-low',
      rate: 1.15,
      ambienceVolume: 0.5,
      sfxEnabled: false,
    });

    appendMatchHistory({
      id: 'm1',
      playedAt: '2026-11-28T22:00:00.000Z',
      playerCount: 10,
      presetName: 'Clássico 10 Jogadores',
      winnerTitle: 'Vitória da Vila!',
      rounds: 3,
    });
    expect(loadMatchHistory()).toHaveLength(1);
  });
});
