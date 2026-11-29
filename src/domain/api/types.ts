export type Faction = 'vila' | 'alcateia' | 'neutro';

export type RoleId =
  | 'lobisomem'
  | 'lobisomem_alfa'
  | 'lobisomem_solitario'
  | 'lacaio'
  | 'aldeao'
  | 'vidente'
  | 'vidente_aura'
  | 'vidente_aprendiz'
  | 'guardiao'
  | 'bruxa'
  | 'cacador'
  | 'macom'
  | 'prefeito'
  | 'menininha'
  | 'anciao'
  | 'cupido'
  | 'bobo_da_corte'
  | 'amaldicoado'
  | 'lider_culto';

export type WakeNightRule = 'every' | 'first_only' | 'none';

export interface RoleDefinition {
  id: RoleId;
  name: string;
  faction: Faction;
  emoji: string;
  accentColor: string;
  balanceWeight: number;
  shortSummary: string;
  nightInstruction: string;
  wakeOrder: number;
  wakeNight: WakeNightRule;
  maxCount: number;
  tags: string[];
}

export type PresetId =
  | 'classico_10'
  | 'intrigas_10'
  | 'lua_sangue_10'
  | 'compacto_7'
  | 'vila_grande_12'
  | 'personalizado';

export type DifficultyLevel = 'iniciante' | 'intermediario' | 'avancado';

export type RoleDeck = Partial<Record<RoleId, number>>;

export interface RolePreset {
  id: PresetId;
  name: string;
  subtitle: string;
  targetPlayers: number;
  minPlayers: number;
  maxPlayers: number;
  difficulty: DifficultyLevel;
  highlightForTen: boolean;
  roles: RoleDeck;
  description: string;
}

export type BalanceVerdict = 'equilibrado' | 'vila_forte' | 'lobos_fortes';

export interface DeckBalanceSummary {
  totalCards: number;
  wolfCount: number;
  villageCount: number;
  neutralCount: number;
  balanceScore: number;
  verdict: BalanceVerdict;
  warnings: string[];
}

export type PlayerAvatar =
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

export interface PlayerInput {
  id: string;
  name: string;
  avatar: PlayerAvatar;
}

export interface PlayerState {
  id: string;
  name: string;
  avatar: PlayerAvatar;
  initialRole: RoleId;
  currentRole: RoleId;
  alive: boolean;
  eliminatedOnRound?: number;
  eliminationCause?: string;
  isLover: boolean;
  loverPartnerId?: string;
  inCult: boolean;
  elderShieldUsed: boolean;
  wolfInfected: boolean;
}

export type GameMode = 'passar_celular' | 'mesa_guiada' | 'moderador';

export type GamePhase =
  | 'setup'
  | 'role_reveal'
  | 'night_intro'
  | 'night_step'
  | 'dawn_report'
  | 'day_debate'
  | 'day_vote'
  | 'hunter_revenge'
  | 'game_over';

export type NightStepType =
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

export interface NightStepState {
  step: NightStepType;
  activePlayerIds: string[];
  title: string;
  subtitle: string;
  requiresTargetCount: 0 | 1 | 2;
  optional?: boolean;
  seerResult?: {
    targetId: string;
    isWolf: boolean;
  };
  witchAttackedTargetId?: string | null;
}

export type PassNightActionKind =
  | 'cupido'
  | 'macom'
  | 'lacaio'
  | 'guardiao'
  | 'lobisomem'
  | 'bruxa'
  | 'vidente'
  | 'vidente_aura'
  | 'lider_culto'
  | 'menininha'
  | 'passivo';

export interface PassNightTurnState {
  playerId: string;
  roleId: RoleId;
  actionKind: PassNightActionKind;
  title: string;
  subtitle: string;
  requiresTargetCount: 0 | 1 | 2;
  packVotesSoFar?: Array<{
    wolfId: string;
    wolfName: string;
    targetId: string;
    targetName: string;
  }>;
  knownWolfAttackTargetId?: string | null;
  wolvesStillPending?: boolean;
  canAlphaInfect?: boolean;
  knownAllyIds?: string[];
  loverPartnerId?: string | null;
  privateNotices?: string[];
}

export interface PassNightTurnSubmission {
  targetIds?: string[];
  alphaInfect?: boolean;
  witchHeal?: boolean;
  witchPoisonTargetId?: string | null;
  girlSpied?: boolean;
  girlCaught?: boolean;
  decoyTargetId?: string | null;
}

export interface NightChoices {
  cupidPair?: [string, string];
  guardianTargetId?: string | null;
  wolfTargetId?: string | null;
  wolfVotes?: Record<string, string>;
  caughtSpyId?: string | null;
  alphaInfect?: boolean;
  witchHeal?: boolean;
  witchPoisonTargetId?: string | null;
  seerTargetId?: string | null;
  auraSeerTargetId?: string | null;
  cultTargetId?: string | null;
}

export interface NightStepSubmission {
  targetIds?: string[];
  alphaInfect?: boolean;
  witchHeal?: boolean;
  witchPoisonTargetId?: string | null;
  caughtSpyId?: string | null;
}

export interface RoundEvent {
  id: string;
  round: number;
  phase: 'noite' | 'dia';
  type: string;
  text: string;
  playerIds: string[];
}

export type WinnerKey =
  | 'vila'
  | 'alcateia'
  | 'amantes'
  | 'bobo_da_corte'
  | 'lobisomem_solitario'
  | 'lider_culto';

export interface WinnerResult {
  winner: WinnerKey;
  title: string;
  reason: string;
  winnerPlayerIds: string[];
}

export interface DawnReport {
  round: number;
  deadPlayerIds: string[];
  savedFromAttack: boolean;
  elderSurvived: boolean;
  convertedToWolf?: boolean;
  spyCaught?: boolean;
  events: string[];
}

export interface GameConfig {
  mode: GameMode;
  presetId: PresetId;
  debateSeconds: number;
  revealVotedRole?: boolean;
  revealDeadRole?: boolean;
}

export interface GameState {
  matchId: string;
  config: GameConfig;
  phase: GamePhase;
  round: number;
  players: PlayerState[];
  revealIndex: number;
  nightQueue: NightStepType[];
  nightStepIndex: number;
  currentNightStep: NightStepState | null;
  passTurnQueue: string[];
  passTurnIndex: number;
  currentPassTurn: PassNightTurnState | null;
  notifiedConvertedIds: string[];
  notifiedPromotedIds: string[];
  nightChoices: NightChoices;
  lastGuardianTargetId: string | null;
  alphaInfectionUsed: boolean;
  witchHealUsed: boolean;
  witchPoisonUsed: boolean;
  dawnReport: DawnReport | null;
  pendingHunterIds: string[];
  nextPhaseAfterHunter: 'dawn_report' | 'night_intro' | null;
  lastLynchedPlayerId: string | null;
  events: RoundEvent[];
  winner: WinnerResult | null;
}

export interface CreateMatchOptions {
  players: PlayerInput[];
  deck: RoleDeck;
  config: GameConfig;
  rng?: () => number;
}
