export type SavedAvatarDto =
  | {
      kind: 'emoji';
      emoji: string;
      bgColor: string;
    }
  | {
      kind: 'photo';
      dataUrl: string;
      bgColor: string;
    };

export interface SavedPlayerDto {
  id: string;
  name: string;
  avatar: SavedAvatarDto;
  lastUsedAt: string;
  gamesPlayed: number;
}

export interface SavedPhotoEntry {
  id: string;
  dataUrl: string;
  label: string;
  createdAt: string;
}

export interface AudioPreferencesDto {
  backend: 'piper' | 'webspeech' | 'silent';
  piperVoiceId:
    | 'pt_BR-faber-medium'
    | 'pt_BR-cadu-medium'
    | 'pt_BR-jeff-medium'
    | 'pt_BR-edresson-low'
    | 'pt_PT-tugão-medium';
  rate: number;
  ambienceVolume: number;
  sfxEnabled: boolean;
}

export interface MatchHistoryEntryDto {
  id: string;
  playedAt: string;
  playerCount: number;
  presetName: string;
  winnerTitle: string;
  rounds: number;
}

export interface ImageCompressOptions {
  size?: number;
  quality?: number;
}
