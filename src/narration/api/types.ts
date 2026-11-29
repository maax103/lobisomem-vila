export type TtsBackend = 'piper' | 'webspeech' | 'silent';

export type PiperVoiceId =
  | 'pt_BR-faber-medium'
  | 'pt_BR-cadu-medium'
  | 'pt_BR-jeff-medium'
  | 'pt_BR-edresson-low'
  | 'pt_PT-tugão-medium';

export interface PiperVoiceMeta {
  id: PiperVoiceId;
  title: string;
  accentLabel: string;
  description: string;
  sizeLabel: string;
  recommended?: boolean;
}

export interface CacheClearResult {
  ok: boolean;
  remainingCount: number;
  message: string;
}

export type TtsDownloadStatus = 'idle' | 'checking' | 'downloading' | 'ready' | 'error';

export interface TtsDownloadState {
  status: TtsDownloadStatus;
  progress: number;
  voiceId: PiperVoiceId;
  cachedVoices: PiperVoiceId[];
  errorMessage?: string;
}

export type AmbienceMood = 'off' | 'night' | 'dawn' | 'tension';

export type SfxKind =
  | 'night_howl'
  | 'dawn_chime'
  | 'heartbeat'
  | 'timer_alarm'
  | 'elimination'
  | 'victory'
  | 'tap';

export interface SpeechTestResult {
  ok: boolean;
  backend: TtsBackend;
  message: string;
  errorCode?: string;
}

export interface NarrationPlaybackState {
  isSpeaking: boolean;
  currentText: string;
  lastText: string;
  lastError?: string | null;
  activeBackend: TtsBackend;
  preferredBackend: TtsBackend;
  voiceId: PiperVoiceId;
  rate: number;
  ambienceVolume: number;
  sfxEnabled: boolean;
  muted: boolean;
  download: TtsDownloadState;
}

export type NarrationMode = 'passar_celular' | 'mesa_guiada' | 'moderador';

export interface NightCueInput {
  step:
    | 'cupido'
    | 'amantes_reconhecimento'
    | 'macons'
    | 'lacaio'
    | 'guardiao'
    | 'lobisomens'
    | 'lobisomem_alfa'
    | 'bruxa'
    | 'vidente'
    | 'vidente_aura'
    | 'lider_culto';
  round: number;
}

export interface DawnNarrationInput {
  round: number;
  victimNames: string[];
  revealedVictims?: Array<{ name: string; roleName: string }>;
  savedFromAttack: boolean;
  elderSurvived: boolean;
  mode?: NarrationMode;
  convertedToWolf?: boolean;
  spyCaught?: boolean;
}

export interface VoteNarrationInput {
  eliminatedName: string | null;
  roleName?: string;
}

export interface VictoryNarrationInput {
  winnerTitle: string;
  reason: string;
}

export interface SpeakOptions {
  interrupt?: boolean;
  sfxBefore?: SfxKind;
  prefetchNextText?: string;
}
