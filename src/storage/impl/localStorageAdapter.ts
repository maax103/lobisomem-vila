import type {
  AudioPreferencesDto,
  MatchHistoryEntryDto,
  SavedPhotoEntry,
  SavedPlayerDto,
} from '../api/types';

const KEYS = {
  savedPlayers: 'lobisomem_vila_v1_saved_players',
  savedPhotos: 'lobisomem_vila_v1_saved_photos',
  lastRosterIds: 'lobisomem_vila_v1_last_roster_ids',
  audioPrefs: 'lobisomem_vila_v1_audio_prefs',
  matchHistory: 'lobisomem_vila_v1_match_history',
} as const;

const MAX_PHOTOS = 30;
const MAX_HISTORY = 20;

export const AVATAR_EMOJIS: string[] = [
  '🐺', '🦊', '🦁', '🦉', '🐸', '🐼',
  '🐨', '🐯', '🐙', '🦄', '🐝', '🐢',
  '🧙', '🧝', '🧛', '🕵️', '🥷', '🤠',
  '👸', '🤴', '🧟', '🎭', '🔮', '🏹',
  '🌙', '🔥', '⚡', '🌟', '🍄', '🍷',
  '😎', '🧐', '😈', '🤠', '🤩', '🥳',
];

export const AVATAR_BG_COLORS: string[] = [
  '#1E293B',
  '#312E81',
  '#4C1D95',
  '#831843',
  '#7F1D1D',
  '#78350F',
  '#14532D',
  '#134E4A',
];

export const DEFAULT_AUDIO_PREFERENCES: AudioPreferencesDto = {
  backend: 'piper',
  piperVoiceId: 'pt_BR-faber-medium',
  rate: 1.0,
  ambienceVolume: 0.35,
  sfxEnabled: true,
};

function getSafeStorage(): Storage | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

function readJson<T>(key: string, fallback: T): T {
  const storage = getSafeStorage();
  if (!storage) return fallback;
  try {
    const raw = storage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown): boolean {
  const storage = getSafeStorage();
  if (!storage) return false;
  try {
    storage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    // Em caso de cota cheia, remove fotos mais antigas e tenta novamente
    try {
      const photos = readJson<SavedPhotoEntry[]>(KEYS.savedPhotos, []);
      if (photos.length > 5) {
        storage.setItem(KEYS.savedPhotos, JSON.stringify(photos.slice(0, Math.floor(photos.length / 2))));
        storage.setItem(key, JSON.stringify(value));
        return true;
      }
    } catch {
      return false;
    }
    return false;
  }
}

export function loadSavedPlayers(): SavedPlayerDto[] {
  const list = readJson<SavedPlayerDto[]>(KEYS.savedPlayers, []);
  return Array.isArray(list) ? list : [];
}

export function upsertSavedPlayers(
  players: Array<{ id: string; name: string; avatar: SavedPlayerDto['avatar'] }>,
  incrementGamesPlayed = false,
): SavedPlayerDto[] {
  const existing = loadSavedPlayers();
  const byId = new Map<string, SavedPlayerDto>(existing.map((p) => [p.id, p]));
  const now = new Date().toISOString();

  for (const player of players) {
    const cleanName = player.name.trim();
    if (!cleanName) continue;
    const prev = byId.get(player.id);
    byId.set(player.id, {
      id: player.id,
      name: cleanName,
      avatar: player.avatar,
      lastUsedAt: now,
      gamesPlayed: (prev?.gamesPlayed ?? 0) + (incrementGamesPlayed ? 1 : 0),
    });

    if (player.avatar.kind === 'photo') {
      savePhotoToGallery(player.avatar.dataUrl, cleanName);
    }
  }

  const merged = Array.from(byId.values()).sort((a, b) =>
    b.lastUsedAt.localeCompare(a.lastUsedAt),
  );
  writeJson(KEYS.savedPlayers, merged.slice(0, 60));
  return merged;
}

export function deleteSavedPlayer(playerId: string): SavedPlayerDto[] {
  const filtered = loadSavedPlayers().filter((p) => p.id !== playerId);
  writeJson(KEYS.savedPlayers, filtered);
  return filtered;
}

export function loadSavedPhotos(): SavedPhotoEntry[] {
  const list = readJson<SavedPhotoEntry[]>(KEYS.savedPhotos, []);
  return Array.isArray(list) ? list : [];
}

export function savePhotoToGallery(dataUrl: string, label = 'Foto da roda'): SavedPhotoEntry[] {
  if (!dataUrl || !dataUrl.startsWith('data:image/')) {
    return loadSavedPhotos();
  }
  const current = loadSavedPhotos();
  const duplicate = current.find((entry) => entry.dataUrl === dataUrl);
  const nextEntry: SavedPhotoEntry = duplicate
    ? { ...duplicate, label: label || duplicate.label }
    : {
        id: `photo-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
        dataUrl,
        label,
        createdAt: new Date().toISOString(),
      };

  const next = [nextEntry, ...current.filter((entry) => entry.dataUrl !== dataUrl)].slice(
    0,
    MAX_PHOTOS,
  );
  writeJson(KEYS.savedPhotos, next);
  return next;
}

export function deleteSavedPhoto(photoId: string): SavedPhotoEntry[] {
  const next = loadSavedPhotos().filter((entry) => entry.id !== photoId);
  writeJson(KEYS.savedPhotos, next);
  return next;
}

export function loadLastRosterIds(): string[] {
  const ids = readJson<string[]>(KEYS.lastRosterIds, []);
  return Array.isArray(ids) ? ids : [];
}

export function saveLastRosterIds(ids: string[]): void {
  writeJson(KEYS.lastRosterIds, ids);
}

export function loadAudioPreferences(): AudioPreferencesDto {
  const saved = readJson<Partial<AudioPreferencesDto>>(KEYS.audioPrefs, {});
  return {
    ...DEFAULT_AUDIO_PREFERENCES,
    ...saved,
  };
}

export function saveAudioPreferences(prefs: AudioPreferencesDto): void {
  writeJson(KEYS.audioPrefs, prefs);
}

export function loadMatchHistory(): MatchHistoryEntryDto[] {
  const list = readJson<MatchHistoryEntryDto[]>(KEYS.matchHistory, []);
  return Array.isArray(list) ? list : [];
}

export function appendMatchHistory(entry: MatchHistoryEntryDto): MatchHistoryEntryDto[] {
  const current = loadMatchHistory();
  const next = [entry, ...current].slice(0, MAX_HISTORY);
  writeJson(KEYS.matchHistory, next);
  return next;
}
