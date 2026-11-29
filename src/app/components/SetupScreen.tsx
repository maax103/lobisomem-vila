import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Download,
  Loader2,
  Pencil,
  Play,
  Plus,
  Scale,
  Share2,
  Smartphone,
  Sparkles,
  Trash2,
  UserPlus,
  Users,
  Volume2,
} from 'lucide-react';
import type {
  Faction,
  GameMode,
  PlayerAvatar,
  PlayerInput,
  PresetId,
  RoleDeck,
  RoleId,
} from '../../domain/api';
import { ROLE_LIST } from '../../domain/impl/roles';
import {
  ROLE_PRESETS,
  adaptPresetToPlayerCount,
  computeDeckBalance,
  countDeckCards,
} from '../../domain/impl/presets';
import type {
  CacheClearResult,
  NarrationPlaybackState,
  PiperVoiceId,
  SpeechTestResult,
  TtsBackend,
} from '../../narration/api';
import { PIPER_VOICE_CATALOG } from '../../narration/impl/piperAdapter';
import type { SavedPhotoEntry, SavedPlayerDto } from '../../storage/api';
import { AVATAR_BG_COLORS, AVATAR_EMOJIS } from '../../storage/impl/localStorageAdapter';
import { PlayerAvatarBadge } from './PlayerAvatarBadge';
import { SortablePlayerList } from './SortablePlayerList';

interface SetupScreenProps {
  players: PlayerInput[];
  savedPlayers: SavedPlayerDto[];
  lastRosterIds: string[];
  savedPhotos: SavedPhotoEntry[];
  presetId: PresetId;
  deck: RoleDeck;
  mode: GameMode;
  debateSeconds: number;
  revealVotedRole: boolean;
  revealDeadRole: boolean;
  narration: NarrationPlaybackState;
  onAddPlayer: (name: string, avatar: PlayerAvatar) => void;
  onUpdatePlayerName: (playerId: string, name: string) => void;
  onRemovePlayer: (playerId: string) => void;
  onReorderPlayers: (orderedIds: string[]) => void;
  onFillToTen: () => void;
  onLoadLastRoster: () => void;
  onAddSavedPlayer: (saved: SavedPlayerDto) => void;
  onDeleteSavedPlayer: (playerId: string) => void;
  onOpenAvatarPicker: (playerId: string) => void;
  onSelectPreset: (presetId: PresetId) => void;
  onUpdateRoleCount: (roleId: RoleId, delta: number) => void;
  onAutoAdaptDeck: () => void;
  onChangeMode: (mode: GameMode) => void;
  onChangeDebateSeconds: (seconds: number) => void;
  onToggleRevealVotedRole: (enabled: boolean) => void;
  onToggleRevealDeadRole: (enabled: boolean) => void;
  onChangeBackend: (backend: TtsBackend) => void;
  onChangePiperVoice: (voiceId: PiperVoiceId) => void;
  onDownloadPiperVoice: (voiceId: PiperVoiceId) => void;
  onRemovePiperVoice: (voiceId: PiperVoiceId) => Promise<CacheClearResult>;
  onClearAllPiperCache: () => Promise<CacheClearResult>;
  onPreviewAmbienceVolume: (volume: number) => void;
  onStopAmbiencePreview: () => void;
  onToggleSfx: (enabled: boolean) => void;
  onTestNarrator: () => Promise<SpeechTestResult>;
  webSpeechDiagnostics?: { supported: boolean; ptVoiceCount: number };
  onOpenEncyclopedia: () => void;
  onOpenShareDeckCatalog: () => void;
  onStartMatch: () => void;
}

type SetupTab = 'players' | 'roles' | 'audio';

const FACTION_GROUPS: Array<{ faction: Faction; title: string; badgeClass: string }> = [
  { faction: 'alcateia', title: 'Alcateia (Mal)', badgeClass: 'text-rose-300' },
  { faction: 'vila', title: 'Vila (Bem)', badgeClass: 'text-emerald-300' },
  { faction: 'neutro', title: 'Neutros / Especiais', badgeClass: 'text-amber-300' },
];

const DEFAULT_NEW_EMOJI_POOL = AVATAR_EMOJIS;

export function SetupScreen(props: SetupScreenProps) {
  const {
    players,
    savedPlayers,
    lastRosterIds,
    presetId,
    deck,
    mode,
    debateSeconds,
    revealVotedRole,
    revealDeadRole,
    narration,
    onAddPlayer,
    onUpdatePlayerName,
    onRemovePlayer,
    onReorderPlayers,
    onFillToTen,
    onLoadLastRoster,
    onAddSavedPlayer,
    onDeleteSavedPlayer,
    onOpenAvatarPicker,
    onSelectPreset,
    onUpdateRoleCount,
    onAutoAdaptDeck,
    onChangeMode,
    onChangeDebateSeconds,
    onToggleRevealVotedRole,
    onToggleRevealDeadRole,
    onChangeBackend,
    onChangePiperVoice,
    onDownloadPiperVoice,
    onRemovePiperVoice,
    onClearAllPiperCache,
    onPreviewAmbienceVolume,
    onStopAmbiencePreview,
    onToggleSfx,
    onTestNarrator,
    webSpeechDiagnostics,
    onOpenEncyclopedia,
    onOpenShareDeckCatalog,
    onStartMatch,
  } = props;

  const [activeTab, setActiveTab] = useState<SetupTab>('players');
  const [newPlayerName, setNewPlayerName] = useState('');
  const [voiceTestFeedback, setVoiceTestFeedback] = useState<{
    status: 'idle' | 'testing' | 'success' | 'error';
    message?: string;
    backend?: TtsBackend;
    errorCode?: string;
  }>({ status: 'idle' });
  const [cacheFeedback, setCacheFeedback] = useState<CacheClearResult | null>(null);
  const [clearingCache, setClearingCache] = useState(false);

  const stopPreviewRef = useRef(onStopAmbiencePreview);

  useEffect(() => {
    stopPreviewRef.current = onStopAmbiencePreview;
  }, [onStopAmbiencePreview]);

  useEffect(() => {
    if (activeTab !== 'audio') {
      stopPreviewRef.current();
    }
  }, [activeTab]);

  useEffect(() => {
    return () => {
      stopPreviewRef.current();
    };
  }, []);

  async function handleClickTestNarrator() {
    setVoiceTestFeedback({ status: 'testing', message: 'Testando voz...' });
    try {
      const result = await onTestNarrator();
      setVoiceTestFeedback({
        status: result.ok ? 'success' : 'error',
        message: result.message,
        backend: result.backend,
        errorCode: result.errorCode,
      });
    } catch (err) {
      setVoiceTestFeedback({
        status: 'error',
        backend: narration.preferredBackend,
        message: err instanceof Error ? err.message : 'Erro ao testar voz.',
      });
    }
  }

  function handleSelectBackend(backend: TtsBackend) {
    setVoiceTestFeedback({ status: 'idle' });
    onChangeBackend(backend);
  }

  async function handleRemoveVoiceCache(voiceId: PiperVoiceId) {
    setClearingCache(true);
    setCacheFeedback(null);
    try {
      const result = await onRemovePiperVoice(voiceId);
      setCacheFeedback(result);
    } finally {
      setClearingCache(false);
    }
  }

  async function handleClearAllVoicesCache() {
    setClearingCache(true);
    setCacheFeedback(null);
    try {
      const result = await onClearAllPiperCache();
      setCacheFeedback(result);
    } finally {
      setClearingCache(false);
    }
  }

  const balance = useMemo(() => computeDeckBalance(deck), [deck]);
  const totalCards = countDeckCards(deck);
  const countsMatch = players.length >= 4 && totalCards === players.length;
  const canStart = countsMatch && balance.wolfCount >= 1;

  const availableSavedPlayers = useMemo(() => {
    const activeIds = new Set(players.map((p) => p.id));
    return savedPlayers.filter((sp) => !activeIds.has(sp.id));
  }, [players, savedPlayers]);

  function handleAddSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = newPlayerName.trim();
    if (!trimmed) return;
    const emoji = DEFAULT_NEW_EMOJI_POOL[players.length % DEFAULT_NEW_EMOJI_POOL.length] ?? '🐺';
    const bgColor = AVATAR_BG_COLORS[players.length % AVATAR_BG_COLORS.length] ?? '#1E293B';
    onAddPlayer(trimmed, { kind: 'emoji', emoji, bgColor });
    setNewPlayerName('');
  }

  const balanceMeterPercent = Math.min(95, Math.max(5, 50 + balance.balanceScore * 2.5));

  return (
    <div className="flex min-h-dvh flex-col pb-28">
      {/* Cabeçalho */}
      <header className="border-b border-slate-800/80 bg-[#0D121F]/95 px-4 pt-5 pb-3.5 backdrop-blur">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-amber-400/15 text-xl ring-1 ring-amber-400/30"
              role="img"
              aria-hidden="true"
            >
              🐺
            </span>
            <div className="min-w-0">
              <h1 className="text-base font-extrabold leading-tight tracking-tight text-white truncate">
                Lobisomem da Vila
              </h1>
              <p className="mt-0.5 text-[11px] text-slate-400 truncate">
                Roda presencial • {ROLE_LIST.length} papéis • IA local
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onOpenEncyclopedia}
            data-testid="open-catalog-btn"
            className="flex shrink-0 whitespace-nowrap items-center gap-1.5 rounded-xl border border-slate-700 bg-[#111726] px-3 py-2 text-xs font-semibold text-amber-300 hover:border-amber-400/50"
          >
            <BookOpen className="h-4 w-4 shrink-0" />
            Catálogo ({ROLE_LIST.length})
          </button>
        </div>

        {/* Abas principais */}
        <nav
          className="mt-4 grid grid-cols-3 gap-1.5 rounded-2xl border border-slate-800/80 bg-[#080B13] p-1.5"
          aria-label="Configuração da partida"
        >
          <button
            type="button"
            onClick={() => setActiveTab('players')}
            className={`flex items-center justify-center gap-1.5 rounded-xl px-2 py-2.5 text-xs font-bold whitespace-nowrap tabular-nums transition ${
              activeTab === 'players'
                ? 'bg-amber-400 text-slate-950'
                : 'text-slate-300 hover:bg-slate-800/70'
            }`}
          >
            <Users className="h-3.5 w-3.5 shrink-0" />
            Turma ({players.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('roles')}
            className={`flex items-center justify-center gap-1.5 rounded-xl px-2 py-2.5 text-xs font-bold whitespace-nowrap tabular-nums transition ${
              activeTab === 'roles'
                ? 'bg-amber-400 text-slate-950'
                : 'text-slate-300 hover:bg-slate-800/70'
            }`}
          >
            <Scale className="h-3.5 w-3.5 shrink-0" />
            Papéis ({totalCards})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('audio')}
            className={`flex items-center justify-center gap-1.5 rounded-xl px-2 py-2.5 text-xs font-bold whitespace-nowrap tabular-nums transition ${
              activeTab === 'audio'
                ? 'bg-amber-400 text-slate-950'
                : 'text-slate-300 hover:bg-slate-800/70'
            }`}
          >
            <Volume2 className="h-3.5 w-3.5 shrink-0" />
            Voz & Mesa
          </button>
        </nav>
      </header>

      <main className="flex-1 space-y-5 px-4 pt-5 pb-32">
        {activeTab === 'players' && (
          <section className="space-y-4" aria-label="Jogadores da roda">
            {/* Adicionar novo jogador */}
            <form onSubmit={handleAddSubmit} className="flex w-full items-center gap-2.5">
              <input
                type="text"
                value={newPlayerName}
                onChange={(e) => setNewPlayerName(e.target.value)}
                placeholder="Nome do amigo (ex: Ana)"
                maxLength={24}
                className="min-h-12 min-w-0 w-full flex-1 rounded-2xl border border-slate-700 bg-[#111726] px-4 text-sm text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
              />
              <button
                type="submit"
                disabled={!newPlayerName.trim()}
                className="flex min-h-12 shrink-0 whitespace-nowrap items-center gap-1.5 rounded-2xl bg-amber-400 px-4 text-sm font-bold text-slate-950 hover:bg-amber-300 disabled:opacity-40"
              >
                <Plus className="h-4 w-4 shrink-0" />
                Adicionar
              </button>
            </form>

            {/* Atalhos para 10 pessoas e turma anterior */}
            <div className="flex flex-wrap gap-2">
              {players.length < 10 && (
                <button
                  type="button"
                  onClick={onFillToTen}
                  className="flex items-center gap-1.5 rounded-xl border border-amber-400/40 bg-amber-400/10 px-3 py-2 text-xs font-semibold text-amber-300 hover:bg-amber-400/20"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  Completar até 10 amigos
                </button>
              )}

              {lastRosterIds.length > 0 && (
                <button
                  type="button"
                  onClick={onLoadLastRoster}
                  className="flex items-center gap-1.5 rounded-xl border border-slate-700 bg-[#111726] px-3 py-2 text-xs font-semibold text-slate-200 hover:border-slate-500"
                >
                  <UserPlus className="h-3.5 w-3.5 text-sky-400" />
                  Carregar última turma ({lastRosterIds.length})
                </button>
              )}
            </div>

            {/* Banner compacto do modo ativo */}
            <div className="flex items-center justify-between gap-2.5 rounded-2xl border border-slate-800 bg-[#111726]/90 px-3.5 py-2.5">
              <div className="flex items-center gap-2 min-w-0">
                <Smartphone className="h-4 w-4 shrink-0 text-amber-300" />
                <p className="text-xs text-slate-200 truncate" data-testid="active-mode-banner">
                  Modo:{' '}
                  <strong className="text-white">
                    {mode === 'passar_celular'
                      ? 'Passar o Celular (Olhos Abertos)'
                      : mode === 'mesa_guiada'
                        ? 'Olhos Fechados (Mesa Guiada)'
                        : 'Moderador (Olhos Fechados)'}
                  </strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('audio')}
                className="shrink-0 whitespace-nowrap rounded-lg border border-slate-700 bg-[#080B13] px-2.5 py-1 text-[11px] font-bold text-amber-300 hover:border-amber-400/50"
              >
                Trocar
              </button>
            </div>

            {/* Jogadores salvos de jogos anteriores */}
            {availableSavedPlayers.length > 0 && (
              <div className="rounded-2xl border border-slate-800 bg-[#111726] p-3.5">
                <p className="text-xs font-semibold text-slate-300 mb-2">
                  Salvos de jogos anteriores (toque para incluir)
                </p>
                <div className="flex flex-wrap gap-2">
                  {availableSavedPlayers.slice(0, 12).map((saved) => (
                    <div
                      key={saved.id}
                      className="flex items-center gap-1.5 rounded-full border border-slate-700 bg-[#080B13] py-1 pl-1.5 pr-2"
                    >
                      <button
                        type="button"
                        onClick={() => onAddSavedPlayer(saved)}
                        className="flex items-center gap-1.5 text-xs font-medium text-slate-200 hover:text-amber-300"
                      >
                        <PlayerAvatarBadge avatar={saved.avatar} name={saved.name} size="xs" />
                        <span>{saved.name}</span>
                        <Plus className="h-3 w-3 text-amber-400" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteSavedPlayer(saved.id)}
                        className="ml-0.5 text-slate-500 hover:text-rose-400"
                        aria-label={`Remover ${saved.name} dos salvos`}
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Lista de jogadores ativos */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-3 px-0.5 text-xs text-slate-400">
                <span>Arraste ⋮⋮ para ordenar · toque no avatar para foto/emoji</span>
                <span className="shrink-0 whitespace-nowrap rounded-full bg-slate-800/90 px-2.5 py-1 text-[11px] font-bold text-amber-300 tabular-nums">
                  {players.length} na roda
                </span>
              </div>

              <SortablePlayerList
                items={players}
                onReorder={onReorderPlayers}
                testIdPrefix="setup"
                rowTestIdPrefix="player-row"
                renderRowContent={(player, index) => (
                  <>
                    <span className="w-4 shrink-0 text-center text-[11px] font-bold text-slate-400 tabular-nums">
                      {index + 1}
                    </span>

                    <button
                      type="button"
                      onClick={() => onOpenAvatarPicker(player.id)}
                      className="group relative shrink-0 rounded-full focus:outline-none focus:ring-2 focus:ring-amber-400"
                      aria-label={`Alterar avatar de ${player.name}`}
                    >
                      <PlayerAvatarBadge avatar={player.avatar} name={player.name} size="md" />
                      <span
                        className="absolute -bottom-0.5 -right-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-amber-400 text-slate-950 ring-2 ring-[#111726]"
                        aria-hidden="true"
                      >
                        <Pencil className="h-2.5 w-2.5" />
                      </span>
                    </button>

                    <div className="min-w-0 flex-1">
                      <input
                        type="text"
                        value={player.name}
                        maxLength={24}
                        onChange={(e) => onUpdatePlayerName(player.id, e.target.value)}
                        aria-label={`Nome do jogador ${index + 1}`}
                        className="w-full rounded-lg border border-transparent bg-transparent px-1.5 py-1.5 text-sm font-semibold text-white hover:border-slate-700 focus:border-amber-400 focus:bg-[#080B13] focus:outline-none"
                      />
                    </div>

                    <button
                      type="button"
                      onClick={() => onRemovePlayer(player.id)}
                      disabled={players.length <= 1}
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-slate-400 hover:bg-rose-950/40 hover:text-rose-400 disabled:opacity-30"
                      aria-label={`Remover ${player.name}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </>
                )}
              />
            </div>
          </section>
        )}

        {activeTab === 'roles' && (
          <section className="space-y-5" aria-label="Sets de personagens e equilíbrio">
            {/* Presets Prontos */}
            <div className="space-y-2.5">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400 px-0.5">
                Sets Prontos Balanceados
              </h2>
              <div className="grid grid-cols-1 gap-3">
                {ROLE_PRESETS.filter((p) => p.id !== 'personalizado').map((preset) => {
                  const selected = presetId === preset.id;
                  const cardCount = countDeckCards(preset.roles);
                  const adaptedPreview =
                    players.length !== cardCount
                      ? countDeckCards(adaptPresetToPlayerCount(preset.id, players.length))
                      : cardCount;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => onSelectPreset(preset.id)}
                      className={`w-full rounded-2xl border p-4 text-left space-y-2.5 transition ${
                        selected
                          ? 'border-amber-400 bg-amber-400/10'
                          : 'border-slate-800 bg-[#111726] hover:border-slate-600'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-bold text-white">{preset.name}</span>
                            {preset.highlightForTen && (
                              <span className="rounded-full bg-amber-400/20 px-2 py-0.5 text-[10px] font-bold text-amber-300">
                                Ideal p/ 10
                              </span>
                            )}
                          </div>
                          <p className="mt-1 text-xs text-slate-400">{preset.subtitle}</p>
                        </div>
                        <span className="shrink-0 whitespace-nowrap rounded-xl bg-[#080B13] px-2.5 py-1 text-[11px] font-semibold text-slate-300 tabular-nums">
                          {adaptedPreview} cartas
                        </span>
                      </div>
                      <p className="text-xs text-slate-300 leading-relaxed">
                        {preset.description}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Medidor de Equilíbrio */}
            <div className="rounded-2xl border border-slate-800 bg-[#111726] p-4 space-y-3.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Equilíbrio do Set
                </span>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                    balance.verdict === 'equilibrado'
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : balance.verdict === 'vila_forte'
                        ? 'bg-sky-500/20 text-sky-300'
                        : 'bg-rose-500/20 text-rose-300'
                  }`}
                >
                  {balance.verdict === 'equilibrado'
                    ? 'Equilibrado'
                    : balance.verdict === 'vila_forte'
                      ? 'Vantagem da Vila'
                      : 'Vantagem da Alcateia'}
                </span>
              </div>

              <div className="space-y-1">
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-gradient-to-r from-rose-500/60 via-emerald-500/70 to-sky-500/60 relative">
                  <div
                    className="absolute top-0 h-full w-2 -translate-x-1/2 rounded-full bg-white shadow"
                    style={{ left: `${balanceMeterPercent}%` }}
                  />
                </div>
                <div className="flex justify-between text-[10px] text-slate-400">
                  <span>Alcateia ({balance.wolfCount} lobos)</span>
                  <span>Neutros ({balance.neutralCount})</span>
                  <span>Vila ({balance.villageCount})</span>
                </div>
              </div>

              {!countsMatch && (
                <div className="flex items-center justify-between gap-2 rounded-xl border border-amber-400/40 bg-amber-400/10 p-3">
                  <p className="text-xs text-amber-200">
                    Você tem <strong>{players.length}</strong> jogadores e{' '}
                    <strong>{totalCards}</strong> cartas selecionadas.
                  </p>
                  <button
                    type="button"
                    onClick={onAutoAdaptDeck}
                    className="shrink-0 rounded-lg bg-amber-400 px-2.5 py-1.5 text-xs font-bold text-slate-950"
                  >
                    Ajustar p/ {players.length}
                  </button>
                </div>
              )}

              {balance.warnings.map((warn) => (
                <p
                  key={warn}
                  className="rounded-xl border border-rose-500/30 bg-rose-950/40 px-3 py-2 text-xs text-rose-200"
                >
                  {warn}
                </p>
              ))}

              <button
                type="button"
                onClick={onOpenShareDeckCatalog}
                data-testid="setup-share-deck-catalog-btn"
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-amber-400/40 bg-amber-400/10 px-3 py-2.5 text-xs font-bold text-amber-200 hover:bg-amber-400/20"
              >
                <Share2 className="h-3.5 w-3.5 shrink-0" />
                Compartilhar link dos papéis desta partida
              </button>
            </div>

            {/* Customização dos Personagens */}
            <div className="space-y-5">
              {FACTION_GROUPS.map((group) => {
                const roles = ROLE_LIST.filter((r) => r.faction === group.faction);
                return (
                  <div key={group.faction} className="space-y-2.5">
                    <h3 className={`text-xs font-bold uppercase tracking-wider px-0.5 ${group.badgeClass}`}>
                      {group.title}
                    </h3>
                    <div className="space-y-2.5">
                      {roles.map((role) => {
                        const qty = deck[role.id] ?? 0;
                        return (
                          <div
                            key={role.id}
                            data-testid={`role-card-${role.id}`}
                            className={`flex flex-col gap-2.5 rounded-2xl border p-3.5 transition ${
                              qty > 0
                                ? 'border-slate-700 bg-[#111726]'
                                : 'border-slate-800/70 bg-[#0B0F1A]'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2.5">
                              <div className="flex items-center gap-2.5 min-w-0">
                                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#080B13] text-xl">
                                  {role.emoji}
                                </span>
                                <div className="min-w-0 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                                  <span className="text-sm font-bold text-white leading-snug">
                                    {role.name}
                                  </span>
                                  <span className="rounded-md bg-[#080B13] px-1.5 py-0.5 text-[10px] font-mono text-slate-400 tabular-nums">
                                    {role.balanceWeight > 0
                                      ? `+${role.balanceWeight}`
                                      : role.balanceWeight}
                                  </span>
                                </div>
                              </div>

                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  disabled={qty <= 0}
                                  onClick={() => onUpdateRoleCount(role.id, -1)}
                                  className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-700 bg-[#080B13] text-base font-bold text-slate-200 disabled:opacity-30"
                                  aria-label={`Diminuir ${role.name}`}
                                >
                                  -
                                </button>
                                <span
                                  className="w-6 text-center text-sm font-bold text-white tabular-nums"
                                  data-testid={`role-count-${role.id}`}
                                >
                                  {qty}
                                </span>
                                <button
                                  type="button"
                                  disabled={qty >= role.maxCount}
                                  onClick={() => onUpdateRoleCount(role.id, 1)}
                                  className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-700 bg-[#080B13] text-base font-bold text-slate-200 disabled:opacity-30"
                                  aria-label={`Aumentar ${role.name}`}
                                >
                                  +
                                </button>
                              </div>
                            </div>

                            <p
                              className="text-xs text-slate-200 leading-relaxed"
                              data-testid={`role-summary-${role.id}`}
                            >
                              {role.shortSummary}
                            </p>

                            <p className="rounded-xl bg-[#080B13]/80 px-2.5 py-2 text-[11px] text-slate-400 leading-relaxed">
                              <span className="font-semibold text-amber-300/90">À noite:</span>{' '}
                              {role.nightInstruction}
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {activeTab === 'audio' && (
          <section className="space-y-5" aria-label="Configuração de mesa e narração por voz">
            {/* Modo de condução */}
            <div className="rounded-2xl border border-slate-800 bg-[#111726] p-4 space-y-3.5">
              <h2 className="text-sm font-bold text-white">Modo da Roda</h2>
              <div className="grid grid-cols-1 gap-2.5">
                <button
                  type="button"
                  onClick={() => onChangeMode('passar_celular')}
                  data-testid="mode-passar-celular-btn"
                  className={`rounded-xl border p-3.5 text-left transition ${
                    mode === 'passar_celular'
                      ? 'border-amber-400 bg-amber-400/10'
                      : 'border-slate-800 bg-[#080B13]'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-bold text-white">
                      Passar o Celular (Olhos Abertos)
                    </p>
                    <span className="rounded-full bg-amber-400/20 px-2 py-0.5 text-[10px] font-bold text-amber-300">
                      Padrão
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-300 leading-relaxed">
                    Todos ficam de olhos abertos. Na 1ª noite, 1 celular passa em ordem para cada jogador revelar sua carta e já agir em segredo; no amanhecer, o narrador explica tudo.
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => onChangeMode('mesa_guiada')}
                  data-testid="mode-olhos-fechados-btn"
                  className={`rounded-xl border p-3.5 text-left transition ${
                    mode === 'mesa_guiada'
                      ? 'border-amber-400 bg-amber-400/10'
                      : 'border-slate-800 bg-[#080B13]'
                  }`}
                >
                  <p className="text-sm font-bold text-white">
                    Olhos Fechados — Mesa Guiada (sem moderador)
                  </p>
                  <p className="mt-1 text-xs text-slate-400 leading-relaxed">
                    Todos fecham os olhos na noite. O narrador chama cada papel por vez para acordar e tocar na tela com cortina de privacidade.
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => onChangeMode('moderador')}
                  data-testid="mode-moderador-btn"
                  className={`rounded-xl border p-3.5 text-left transition ${
                    mode === 'moderador'
                      ? 'border-amber-400 bg-amber-400/10'
                      : 'border-slate-800 bg-[#080B13]'
                  }`}
                >
                  <p className="text-sm font-bold text-white">
                    Modo Moderador (Olhos Fechados com 1 mestre)
                  </p>
                  <p className="mt-1 text-xs text-slate-400 leading-relaxed">
                    Um mestre conduz a roda de olhos fechados, vê o painel completo e marca as escolhas de cada papel.
                  </p>
                </button>
              </div>

              <div className="pt-1">
                <p className="text-xs font-semibold text-slate-300 mb-2">Tempo padrão do debate</p>
                <div className="grid grid-cols-3 gap-2">
                  {[180, 300, 420].map((sec) => (
                    <button
                      key={sec}
                      type="button"
                      onClick={() => onChangeDebateSeconds(sec)}
                      className={`min-h-11 rounded-xl border text-xs font-bold tabular-nums ${
                        debateSeconds === sec
                          ? 'border-amber-400 bg-amber-400/15 text-amber-300'
                          : 'border-slate-700 bg-[#080B13] text-slate-300'
                      }`}
                    >
                      {Math.round(sec / 60)} min
                    </button>
                  ))}
                </div>
              </div>

              <label className="flex items-start justify-between gap-3 rounded-xl border border-slate-800 bg-[#080B13] px-3.5 py-3 text-left">
                <div className="min-w-0">
                  <span className="block text-xs font-bold text-white">
                    Revelar papel de quem for votado
                  </span>
                  <span className="mt-0.5 block text-[11px] text-slate-400 leading-relaxed">
                    Desligado por padrão: mantém em segredo o papel de quem for eliminado na votação do dia.
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={revealVotedRole}
                  onChange={(e) => onToggleRevealVotedRole(e.target.checked)}
                  data-testid="toggle-reveal-voted-role"
                  className="mt-0.5 h-4 w-4 shrink-0 accent-amber-400"
                />
              </label>

              <label className="flex items-start justify-between gap-3 rounded-xl border border-slate-800 bg-[#080B13] px-3.5 py-3 text-left">
                <div className="min-w-0">
                  <span className="block text-xs font-bold text-white">
                    Revelar papel de quem morreu
                  </span>
                  <span className="mt-0.5 block text-[11px] text-slate-400 leading-relaxed">
                    Desligado por padrão: mantém em segredo o papel de quem morrer à noite ou por poderes (revelado só no fim do jogo).
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={revealDeadRole}
                  onChange={(e) => onToggleRevealDeadRole(e.target.checked)}
                  data-testid="toggle-reveal-dead-role"
                  className="mt-0.5 h-4 w-4 shrink-0 accent-amber-400"
                />
              </label>
            </div>

            {/* Motor de Fala Local */}
            <div className="rounded-2xl border border-slate-800 bg-[#111726] p-4 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="text-sm font-bold text-white">Narrador com Modelo de Fala Local</h2>
                  <p className="mt-0.5 text-xs text-slate-400">
                    Roda 100% no seu navegador com cache offline
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleClickTestNarrator()}
                  disabled={voiceTestFeedback.status === 'testing'}
                  data-testid="test-narrator-btn"
                  className="flex shrink-0 whitespace-nowrap items-center gap-1.5 rounded-xl bg-amber-400 px-3.5 py-2.5 text-xs font-bold text-slate-950 hover:bg-amber-300 disabled:opacity-60"
                >
                  {voiceTestFeedback.status === 'testing' ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />
                      Testando...
                    </>
                  ) : (
                    <>
                      <Play className="h-3.5 w-3.5 shrink-0" />
                      Testar Voz
                    </>
                  )}
                </button>
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    ['piper', 'IA Neural'],
                    ['webspeech', 'Voz Nativa'],
                    ['silent', 'Só Texto'],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => handleSelectBackend(key)}
                    className={`min-h-11 rounded-xl border px-2 text-xs font-bold ${
                      narration.preferredBackend === key
                        ? 'border-amber-400 bg-amber-400/15 text-amber-300'
                        : 'border-slate-700 bg-[#080B13] text-slate-300'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {voiceTestFeedback.status !== 'idle' && (
                <div
                  data-testid="voice-test-feedback"
                  role={voiceTestFeedback.status === 'error' ? 'alert' : 'status'}
                  className={`rounded-xl border p-3 text-xs leading-relaxed ${
                    voiceTestFeedback.status === 'error'
                      ? 'border-rose-500/40 bg-rose-950/35 text-rose-200'
                      : voiceTestFeedback.status === 'success'
                        ? 'border-emerald-500/40 bg-emerald-950/30 text-emerald-200'
                        : 'border-amber-400/40 bg-amber-400/10 text-amber-200'
                  }`}
                >
                  <div className="flex items-start gap-2">
                    {voiceTestFeedback.status === 'error' ? (
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-300" />
                    ) : voiceTestFeedback.status === 'success' ? (
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" />
                    ) : (
                      <Loader2 className="mt-0.5 h-4 w-4 shrink-0 animate-spin text-amber-300" />
                    )}
                    <div className="min-w-0 flex-1 space-y-2">
                      <p>{voiceTestFeedback.message}</p>
                      {voiceTestFeedback.status === 'error' &&
                        (voiceTestFeedback.backend === 'webspeech' ||
                          voiceTestFeedback.errorCode === 'unsupported' ||
                          voiceTestFeedback.errorCode === 'timeout-no-start' ||
                          voiceTestFeedback.errorCode === 'voice-unavailable' ||
                          voiceTestFeedback.errorCode === 'language-unavailable') && (
                          <button
                            type="button"
                            data-testid="fallback-to-piper-btn"
                            onClick={() => {
                              setVoiceTestFeedback({ status: 'idle' });
                              onChangeBackend('piper');
                              if (!narration.download.cachedVoices.includes(narration.voiceId)) {
                                onDownloadPiperVoice(narration.voiceId);
                              }
                            }}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-amber-400 px-3 py-1.5 text-[11px] font-bold text-slate-950 hover:bg-amber-300"
                          >
                            <Download className="h-3.5 w-3.5 shrink-0" />
                            Usar IA Neural Offline
                          </button>
                        )}
                    </div>
                  </div>
                </div>
              )}

              {narration.preferredBackend === 'webspeech' && (
                <div className="rounded-xl border border-slate-800 bg-[#080B13] p-3 text-[11px] leading-relaxed text-slate-300 space-y-1">
                  <p className="font-semibold text-slate-200">
                    {!webSpeechDiagnostics?.supported
                      ? 'Voz Nativa indisponível neste navegador.'
                      : webSpeechDiagnostics.ptVoiceCount > 0
                        ? `Voz Nativa pronta (${webSpeechDiagnostics.ptVoiceCount} voz(es) PT detectada(s)).`
                        : 'Nenhuma voz PT-BR listada ainda pelo sistema (o navegador tentará a voz padrão).'}
                  </p>
                  <p className="text-slate-400">
                    Dica no iPhone: desative a chave lateral de silencioso e confira Ajustes &gt; Acessibilidade &gt; Conteúdo Falado &gt; Vozes &gt; Português (Brasil). Se preferir áudio garantido offline, escolha <strong>IA Neural</strong>.
                  </p>
                </div>
              )}

              {narration.preferredBackend === 'piper' && (
                <div className="space-y-3 rounded-xl border border-slate-800 bg-[#080B13] p-3">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-semibold text-slate-300">
                        Vozes da IA Neural ({PIPER_VOICE_CATALOG.length} opções)
                      </p>
                      <span className="text-[10px] font-semibold text-slate-400 tabular-nums">
                        {narration.download.cachedVoices.length} em cache
                      </span>
                    </div>
                    <div className="grid grid-cols-1 gap-2">
                      {PIPER_VOICE_CATALOG.map((voice) => {
                        const isSelected = narration.voiceId === voice.id;
                        const isCached = narration.download.cachedVoices.includes(voice.id);
                        return (
                          <button
                            key={voice.id}
                            type="button"
                            onClick={() => {
                              setCacheFeedback(null);
                              onChangePiperVoice(voice.id);
                            }}
                            data-testid={`piper-voice-${voice.id}`}
                            className={`rounded-xl border p-2.5 text-left transition ${
                              isSelected
                                ? 'border-amber-400 bg-amber-400/10'
                                : 'border-slate-800 bg-[#111726] hover:border-slate-700'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                                <span className="text-xs font-bold text-white">{voice.title}</span>
                                <span className="rounded-md border border-slate-700 bg-[#080B13] px-1.5 py-0.5 text-[10px] font-bold text-slate-300">
                                  {voice.accentLabel}
                                </span>
                                {voice.recommended && (
                                  <span className="rounded-md bg-amber-400/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
                                    Recomendada
                                  </span>
                                )}
                              </div>
                              <span
                                className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                  isCached
                                    ? 'bg-emerald-500/20 text-emerald-300'
                                    : 'bg-slate-800 text-slate-400'
                                }`}
                              >
                                {isCached ? 'Offline OK' : voice.sizeLabel}
                              </span>
                            </div>
                            <p className="mt-0.5 text-[11px] text-slate-400 leading-snug">
                              {voice.description}
                            </p>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {narration.download.status === 'downloading' ? (
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs text-amber-300">
                        <span className="flex items-center gap-1.5">
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          Baixando modelo neural para uso offline...
                        </span>
                        <span>{narration.download.progress}%</span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
                        <div
                          className="h-full bg-amber-400 transition-all"
                          style={{ width: `${narration.download.progress}%` }}
                        />
                      </div>
                    </div>
                  ) : narration.download.cachedVoices.includes(narration.voiceId) ? (
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-emerald-300">
                        Modelo neural salvo no aparelho e pronto para uso offline.
                      </span>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          disabled={clearingCache}
                          onClick={() => void handleRemoveVoiceCache(narration.voiceId)}
                          data-testid="clear-piper-cache-btn"
                          className="rounded-lg border border-slate-700 px-2.5 py-1 text-[11px] font-semibold text-slate-200 hover:border-rose-400 hover:text-rose-300 disabled:opacity-50"
                        >
                          {clearingCache ? 'Limpando...' : 'Limpar cache'}
                        </button>
                        {narration.download.cachedVoices.length > 1 && (
                          <button
                            type="button"
                            disabled={clearingCache}
                            onClick={() => void handleClearAllVoicesCache()}
                            data-testid="clear-all-piper-cache-btn"
                            className="rounded-lg border border-rose-500/40 px-2.5 py-1 text-[11px] font-semibold text-rose-200 hover:bg-rose-500/20 disabled:opacity-50"
                          >
                            Limpar todas ({narration.download.cachedVoices.length})
                          </button>
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <button
                        type="button"
                        onClick={() => {
                          setCacheFeedback(null);
                          onDownloadPiperVoice(narration.voiceId);
                        }}
                        data-testid="download-piper-voice-btn"
                        className="flex w-full min-h-11 items-center justify-center gap-2 rounded-xl border border-amber-400/50 bg-amber-400/15 px-3 text-xs font-bold text-amber-200 hover:bg-amber-400/25"
                      >
                        <Download className="h-4 w-4" />
                        Baixar voz selecionada para rodar offline
                      </button>

                      {narration.download.cachedVoices.length > 0 && (
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] text-slate-400">
                            Outras vozes em cache: {narration.download.cachedVoices.length}
                          </span>
                          <button
                            type="button"
                            disabled={clearingCache}
                            onClick={() => void handleClearAllVoicesCache()}
                            data-testid="clear-all-piper-cache-btn"
                            className="rounded-lg border border-slate-700 px-2.5 py-1 text-[11px] font-semibold text-slate-300 hover:border-rose-400 hover:text-rose-300 disabled:opacity-50"
                          >
                            {clearingCache ? 'Limpando...' : 'Limpar cache'}
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {cacheFeedback && (
                    <p
                      data-testid="cache-clear-feedback"
                      className={`text-xs ${cacheFeedback.ok ? 'text-emerald-300' : 'text-rose-300'}`}
                    >
                      {cacheFeedback.message}
                    </p>
                  )}

                  {narration.download.errorMessage && (
                    <p className="text-xs text-rose-300">
                      {narration.download.errorMessage} (Enquanto isso, a Voz Nativa funciona automaticamente.)
                    </p>
                  )}

                  {!narration.download.cachedVoices.includes(narration.voiceId) && (
                    <p className="text-[11px] text-slate-400">
                      Sem baixar ainda? Sem problemas — a partida usa a Voz Nativa do aparelho automaticamente como fallback.
                    </p>
                  )}
                </div>
              )}

              {/* Ambiente e SFX */}
              <div className="space-y-3 pt-1">
                <div className="space-y-1.5">
                  <div
                    className="flex items-center justify-between gap-3 text-xs"
                    data-testid="ambience-slider-header"
                  >
                    <label
                      htmlFor="ambience-volume-range"
                      className="min-w-0 flex-1 truncate font-semibold text-slate-200"
                    >
                      Som ambiente noturno
                    </label>
                    <span
                      data-testid="ambience-volume-value"
                      className="w-12 shrink-0 text-right font-mono font-bold tabular-nums text-amber-300"
                    >
                      {Math.round(narration.ambienceVolume * 100)}%
                    </span>
                  </div>
                  <p className="text-[11px] leading-snug text-slate-400">
                    Ajuda a mascarar ruídos na roda · arraste para ouvir o nível ao vivo.
                  </p>
                  <input
                    id="ambience-volume-range"
                    data-testid="ambience-volume-slider"
                    type="range"
                    min={0}
                    max={100}
                    value={Math.round(narration.ambienceVolume * 100)}
                    onPointerDown={() => onPreviewAmbienceVolume(narration.ambienceVolume)}
                    onChange={(e) => onPreviewAmbienceVolume(Number(e.target.value) / 100)}
                    className="w-full accent-amber-400"
                  />
                </div>

                <label className="flex items-center justify-between rounded-xl border border-slate-800 bg-[#080B13] px-3 py-2.5 text-xs text-slate-200">
                  <span>Efeitos sonoros (uivo, sino do amanhecer, despertador, eliminação)</span>
                  <input
                    type="checkbox"
                    checked={narration.sfxEnabled}
                    onChange={(e) => onToggleSfx(e.target.checked)}
                    className="h-4 w-4 accent-amber-400"
                  />
                </label>
              </div>
            </div>
          </section>
        )}
      </main>

      {/* Rodapé fixo para iniciar partida */}
      <footer
        data-testid="bottom-action-bar"
        className="fixed bottom-0 left-0 right-0 z-30 border-t border-slate-800 bg-[#080B13]/95 px-4 py-3.5 backdrop-blur pb-[max(0.875rem,env(safe-area-inset-bottom))]"
      >
        <div className="mx-auto flex max-w-lg items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-bold text-white truncate tabular-nums">
              {players.length} jogadores · {totalCards} cartas
            </p>
            <p className="mt-0.5 text-[11px] text-slate-400 truncate tabular-nums">
              {countsMatch
                ? `${balance.wolfCount} lobos · ${balance.villageCount} vila · ${balance.neutralCount} neutros`
                : 'Ajuste os papéis para igualar os jogadores'}
            </p>
          </div>

          {!countsMatch && players.length >= 4 ? (
            <button
              type="button"
              onClick={onAutoAdaptDeck}
              className="min-h-12 shrink-0 whitespace-nowrap rounded-2xl border border-amber-400 bg-amber-400/15 px-4 text-xs font-bold text-amber-300"
            >
              Ajustar & Iniciar
            </button>
          ) : (
            <button
              type="button"
              disabled={!canStart}
              onClick={onStartMatch}
              data-testid="start-match-btn"
              className="min-h-12 shrink-0 whitespace-nowrap rounded-2xl bg-amber-400 px-5 text-sm font-extrabold text-slate-950 shadow-lg hover:bg-amber-300 disabled:opacity-40"
            >
              Iniciar Partida
            </button>
          )}
        </div>
      </footer>
    </div>
  );
}
