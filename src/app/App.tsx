import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  GameMode,
  GameState,
  NightStepSubmission,
  PassNightTurnSubmission,
  PlayerAvatar,
  PlayerInput,
  PresetId,
  RoleDeck,
  RoleId,
} from '../domain/api';
import {
  createMatch,
  getAlivePlayers,
  markRoleRevealed,
  reorderMatchPlayers,
  revealAllRolesForModerator,
  startDebate,
  startNight,
  startVoting,
  submitDayVote,
  submitHunterShot,
  submitNightStep,
  submitPassNightTurn,
} from '../domain/impl/engine';
import {
  type CatalogScope,
  deriveDeckFromPlayers,
  parseCatalogSearchParams,
} from '../domain/impl/catalogLink';
import { adaptPresetToPlayerCount, getPresetById } from '../domain/impl/presets';
import { getRoleDefinition } from '../domain/impl/roles';
import type {
  NarrationPlaybackState,
  PiperVoiceId,
  SpeechTestResult,
  TtsBackend,
} from '../narration/api';
import { getSharedNarratorController } from '../narration/impl/narratorController';
import {
  buildDawnSpeech,
  buildDebateStartSpeech,
  buildDebateTimeUpSpeech,
  buildDebateWarningSpeech,
  buildHunterRevengeSpeech,
  buildNarratorTestPhrase,
  buildNightIntroSpeech,
  buildNightSleepSpeech,
  buildNightStepSpeech,
  buildPassTurnSpeech,
  buildVictorySpeech,
  buildVoteEliminationSpeech,
} from '../narration/impl/scriptBuilder';
import type { SavedPhotoEntry, SavedPlayerDto } from '../storage/api';
import {
  AVATAR_BG_COLORS,
  AVATAR_EMOJIS,
  appendMatchHistory,
  deleteSavedPhoto,
  deleteSavedPlayer,
  loadAudioPreferences,
  loadLastRosterIds,
  loadSavedPhotos,
  loadSavedPlayers,
  saveAudioPreferences,
  saveLastRosterIds,
  savePhotoToGallery,
  upsertSavedPlayers,
} from '../storage/impl/localStorageAdapter';
import { AvatarPickerModal } from './components/AvatarPickerModal';
import { DawnAndDayScreen } from './components/DawnAndDayScreen';
import { GameOverScreen } from './components/GameOverScreen';
import { NightScreen } from './components/NightScreen';
import { ReorderPlayersModal } from './components/ReorderPlayersModal';
import { RoleCatalogView } from './components/RoleCatalogView';
import { RoleRevealScreen } from './components/RoleRevealScreen';
import { SetupScreen } from './components/SetupScreen';

const DEFAULT_TEN_NAMES = [
  'Ana',
  'Bruno',
  'Carla',
  'Diego',
  'Elena',
  'Felipe',
  'Gabi',
  'Hugo',
  'Iara',
  'João',
];

function createDefaultTenPlayers(): PlayerInput[] {
  return DEFAULT_TEN_NAMES.map((name, idx) => ({
    id: `player-default-${idx + 1}`,
    name,
    avatar: {
      kind: 'emoji',
      emoji: AVATAR_EMOJIS[idx % AVATAR_EMOJIS.length]!,
      bgColor: AVATAR_BG_COLORS[idx % AVATAR_BG_COLORS.length]!,
    },
  }));
}

function hydrateInitialRoster(): {
  players: PlayerInput[];
  savedPlayers: SavedPlayerDto[];
  lastRosterIds: string[];
  savedPhotos: SavedPhotoEntry[];
} {
  const savedPlayers = loadSavedPlayers();
  const lastRosterIds = loadLastRosterIds();
  const savedPhotos = loadSavedPhotos();

  if (lastRosterIds.length >= 4 && savedPlayers.length > 0) {
    const byId = new Map(savedPlayers.map((p) => [p.id, p]));
    const restored = lastRosterIds
      .map((id) => byId.get(id))
      .filter((p): p is SavedPlayerDto => Boolean(p))
      .map((p) => ({
        id: p.id,
        name: p.name,
        avatar: p.avatar,
      }));
    if (restored.length >= 4) {
      return { players: restored, savedPlayers, lastRosterIds, savedPhotos };
    }
  }

  return {
    players: createDefaultTenPlayers(),
    savedPlayers,
    lastRosterIds,
    savedPhotos,
  };
}

export function App() {
  const narrator = useMemo(() => getSharedNarratorController(), []);
  const initialData = useMemo(() => hydrateInitialRoster(), []);

  const [players, setPlayers] = useState<PlayerInput[]>(initialData.players);
  const [savedPlayers, setSavedPlayers] = useState<SavedPlayerDto[]>(initialData.savedPlayers);
  const [lastRosterIds, setLastRosterIds] = useState<string[]>(initialData.lastRosterIds);
  const [savedPhotos, setSavedPhotos] = useState<SavedPhotoEntry[]>(initialData.savedPhotos);

  const [presetId, setPresetId] = useState<PresetId>('classico_10');
  const [deck, setDeck] = useState<RoleDeck>(() =>
    adaptPresetToPlayerCount('classico_10', initialData.players.length),
  );
  const [mode, setMode] = useState<GameMode>('passar_celular');
  const [debateSeconds, setDebateSeconds] = useState<number>(300);
  const [revealVotedRole, setRevealVotedRole] = useState<boolean>(false);
  const [revealDeadRole, setRevealDeadRole] = useState<boolean>(false);

  const [matchState, setMatchState] = useState<GameState | null>(null);
  const [narrationState, setNarrationState] = useState<NarrationPlaybackState>(() =>
    narrator.getState(),
  );

  const [avatarPickerPlayerId, setAvatarPickerPlayerId] = useState<string | null>(null);
  const [standaloneCatalog, setStandaloneCatalog] = useState(() =>
    typeof window !== 'undefined'
      ? parseCatalogSearchParams(window.location.search)
      : { open: false, scope: 'all' as CatalogScope, deck: null },
  );
  const [catalogModal, setCatalogModal] = useState<{
    open: boolean;
    initialScope: CatalogScope;
    deck: RoleDeck | null;
  }>({ open: false, initialScope: 'all', deck: null });
  const [reorderModalOpen, setReorderModalOpen] = useState(false);

  const recordedVictoryMatchIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handlePopState = () => {
      setStandaloneCatalog(parseCatalogSearchParams(window.location.search));
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  // Inicializa preferências de áudio e subscrição do narrador
  useEffect(() => {
    const prefs = loadAudioPreferences();
    void narrator.init({
      backend: prefs.backend,
      voiceId: prefs.piperVoiceId,
      rate: prefs.rate,
      ambienceVolume: prefs.ambienceVolume,
      sfxEnabled: prefs.sfxEnabled,
    });
    const unsub = narrator.subscribe((next) => setNarrationState(next));
    return () => {
      unsub();
      narrator.setAmbienceMood('off');
      void narrator.releaseWakeLock();
    };
  }, [narrator]);

  // Persiste preferências de áudio sempre que mudarem
  const persistAudioPrefs = useCallback(
    (patch: Partial<ReturnType<typeof loadAudioPreferences>>) => {
      const cur = loadAudioPreferences();
      saveAudioPreferences({ ...cur, ...patch });
    },
    [],
  );

  // Mantém som ambiente e WakeLock alinhados com a fase da partida
  useEffect(() => {
    if (!matchState) {
      narrator.setAmbienceMood('off');
      void narrator.releaseWakeLock();
      return;
    }

    void narrator.acquireWakeLock();

    if (matchState.phase === 'night_intro' || matchState.phase === 'night_step') {
      narrator.setAmbienceMood('night');
    } else if (matchState.phase === 'day_vote' || matchState.phase === 'hunter_revenge') {
      narrator.setAmbienceMood('tension');
    } else if (matchState.phase === 'dawn_report' || matchState.phase === 'day_debate') {
      narrator.setAmbienceMood('dawn');
    } else {
      narrator.setAmbienceMood('off');
    }
  }, [matchState, narrator]);

  // Registra histórico e anuncia vitória quando game_over ocorre
  useEffect(() => {
    if (!matchState || matchState.phase !== 'game_over' || !matchState.winner) return;
    if (recordedVictoryMatchIdRef.current === matchState.matchId) return;

    recordedVictoryMatchIdRef.current = matchState.matchId;
    appendMatchHistory({
      id: matchState.matchId,
      playedAt: new Date().toISOString(),
      playerCount: matchState.players.length,
      presetName: getPresetById(matchState.config.presetId).name,
      winnerTitle: matchState.winner.title,
      rounds: matchState.round,
    });

    void narrator.speak(
      buildVictorySpeech({
        winnerTitle: matchState.winner.title,
        reason: matchState.winner.reason,
      }),
      { sfxBefore: 'victory' },
    );
  }, [matchState, narrator]);

  function handleAddPlayer(name: string, avatar: PlayerAvatar) {
    const id = `player-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    const newPlayer: PlayerInput = { id, name, avatar };
    setPlayers((prev) => [...prev, newPlayer]);
    setSavedPlayers(upsertSavedPlayers([newPlayer], false));
  }

  function handleUpdatePlayerName(playerId: string, name: string) {
    setPlayers((prev) => prev.map((p) => (p.id === playerId ? { ...p, name } : p)));
  }

  function reorderItemsByIds<T extends { id: string }>(items: T[], orderedIds: string[]): T[] {
    const byId = new Map(items.map((item) => [item.id, item]));
    const seen = new Set<string>();
    const next: T[] = [];
    for (const id of orderedIds) {
      if (seen.has(id)) continue;
      const item = byId.get(id);
      if (!item) continue;
      seen.add(id);
      next.push(item);
    }
    for (const item of items) {
      if (!seen.has(item.id)) next.push(item);
    }
    return next;
  }

  function handleRemovePlayer(playerId: string) {
    setPlayers((prev) => prev.filter((p) => p.id !== playerId));
  }

  function handleReorderSetupPlayers(orderedIds: string[]) {
    setPlayers((prev) => reorderItemsByIds(prev, orderedIds));
  }

  function handleReorderMatchPlayers(orderedIds: string[]) {
    setMatchState((prev) => (prev ? reorderMatchPlayers(prev, orderedIds) : prev));
    setPlayers((prev) => reorderItemsByIds(prev, orderedIds));
  }

  function handleFillToTen() {
    setPlayers((prev) => {
      const needed = 10 - prev.length;
      if (needed <= 0) return prev;
      const existingNames = new Set(prev.map((p) => p.name.toLowerCase()));
      const additions: PlayerInput[] = [];
      let candidateIdx = 0;

      while (additions.length < needed) {
        const baseName = DEFAULT_TEN_NAMES[candidateIdx % DEFAULT_TEN_NAMES.length]!;
        const finalName = existingNames.has(baseName.toLowerCase())
          ? `Amigo ${prev.length + additions.length + 1}`
          : baseName;
        existingNames.add(finalName.toLowerCase());
        const offset = prev.length + additions.length;
        additions.push({
          id: `player-fill-${Date.now().toString(36)}-${offset}`,
          name: finalName,
          avatar: {
            kind: 'emoji',
            emoji: AVATAR_EMOJIS[offset % AVATAR_EMOJIS.length]!,
            bgColor: AVATAR_BG_COLORS[offset % AVATAR_BG_COLORS.length]!,
          },
        });
        candidateIdx++;
      }

      const next = [...prev, ...additions];
      if (presetId !== 'personalizado') {
        setDeck(adaptPresetToPlayerCount(presetId, next.length));
      }
      return next;
    });
  }

  function handleLoadLastRoster() {
    const byId = new Map(savedPlayers.map((p) => [p.id, p]));
    const restored = lastRosterIds
      .map((id) => byId.get(id))
      .filter((p): p is SavedPlayerDto => Boolean(p))
      .map((p) => ({ id: p.id, name: p.name, avatar: p.avatar }));

    if (restored.length > 0) {
      setPlayers(restored);
      if (presetId !== 'personalizado') {
        setDeck(adaptPresetToPlayerCount(presetId, restored.length));
      }
    }
  }

  function handleAddSavedPlayer(saved: SavedPlayerDto) {
    setPlayers((prev) => {
      if (prev.some((p) => p.id === saved.id)) return prev;
      return [...prev, { id: saved.id, name: saved.name, avatar: saved.avatar }];
    });
  }

  function handleDeleteSavedPlayer(playerId: string) {
    setSavedPlayers(deleteSavedPlayer(playerId));
  }

  function handleSelectAvatar(avatar: PlayerAvatar) {
    if (!avatarPickerPlayerId) return;
    setPlayers((prev) => {
      const next = prev.map((p) => (p.id === avatarPickerPlayerId ? { ...p, avatar } : p));
      const changed = next.find((p) => p.id === avatarPickerPlayerId);
      if (changed) {
        setSavedPlayers(upsertSavedPlayers([changed], false));
      }
      return next;
    });
  }

  function handleSavePhoto(dataUrl: string, label: string) {
    setSavedPhotos(savePhotoToGallery(dataUrl, label));
  }

  function handleDeletePhoto(photoId: string) {
    setSavedPhotos(deleteSavedPhoto(photoId));
  }

  function handleSelectPreset(nextPresetId: PresetId) {
    setPresetId(nextPresetId);
    setDeck(adaptPresetToPlayerCount(nextPresetId, players.length));
  }

  function handleUpdateRoleCount(roleId: RoleId, delta: number) {
    setPresetId('personalizado');
    setDeck((prev) => {
      const def = getRoleDefinition(roleId);
      const nextVal = Math.min(def.maxCount, Math.max(0, (prev[roleId] ?? 0) + delta));
      const next = { ...prev };
      if (nextVal === 0) {
        delete next[roleId];
      } else {
        next[roleId] = nextVal;
      }
      return next;
    });
  }

  function handleAutoAdaptDeck() {
    const targetPreset = presetId === 'personalizado' ? 'classico_10' : presetId;
    setDeck(adaptPresetToPlayerCount(targetPreset, players.length));
  }

  const handleTestNarrator = useCallback((): Promise<SpeechTestResult> => {
    void narrator.unlockAudio();
    return narrator.testVoice(buildNarratorTestPhrase());
  }, [narrator]);

  const handlePreviewAmbienceVolume = useCallback(
    (volume: number) => {
      narrator.previewAmbienceVolume(volume);
      persistAudioPrefs({ ambienceVolume: volume });
    },
    [narrator, persistAudioPrefs],
  );

  const handleStopAmbiencePreview = useCallback(() => {
    narrator.stopAmbiencePreview();
  }, [narrator]);

  function startMatchNow(roster: PlayerInput[]) {
    setReorderModalOpen(false);
    narrator.stopAmbiencePreview();
    void narrator.unlockAudio();
    const updatedSaved = upsertSavedPlayers(roster, true);
    setSavedPlayers(updatedSaved);
    const ids = roster.map((p) => p.id);
    saveLastRosterIds(ids);
    setLastRosterIds(ids);

    const match = createMatch({
      players: roster,
      deck,
      config: {
        mode,
        presetId,
        debateSeconds,
        revealVotedRole,
        revealDeadRole,
      },
    });
    recordedVictoryMatchIdRef.current = null;
    if (match.phase === 'night_intro') {
      handleTransitionToNightIntro(match);
    } else {
      setMatchState(match);
    }
  }

  function announceNightStep(nextState: GameState) {
    if (nextState.phase === 'night_step' && nextState.currentNightStep) {
      const nextIndex = nextState.nightStepIndex + 1;
      const nextQueueStep = nextState.nightQueue[nextIndex];
      const nextCue = nextQueueStep
        ? buildNightStepSpeech({ step: nextQueueStep, round: nextState.round })
        : undefined;

      void narrator.speak(
        buildNightStepSpeech({
          step: nextState.currentNightStep.step,
          round: nextState.round,
        }),
        { prefetchNextText: nextCue },
      );
    } else if (nextState.phase === 'dawn_report' && nextState.dawnReport) {
      const deadPlayers = nextState.dawnReport.deadPlayerIds
        .map((id) => nextState.players.find((p) => p.id === id))
        .filter((p): p is NonNullable<typeof p> => Boolean(p));
      const victimNames = deadPlayers.map((p) => p.name);
      const revealedVictims = nextState.config.revealDeadRole
        ? deadPlayers.map((p) => ({
            name: p.name,
            roleName: getRoleDefinition(p.currentRole).name,
          }))
        : undefined;
      void narrator.speak(
        buildDawnSpeech({
          round: nextState.round,
          victimNames,
          revealedVictims,
          savedFromAttack: nextState.dawnReport.savedFromAttack,
          elderSurvived: nextState.dawnReport.elderSurvived,
          mode: nextState.config.mode,
          convertedToWolf: nextState.dawnReport.convertedToWolf,
          spyCaught: nextState.dawnReport.spyCaught,
        }),
        { sfxBefore: 'dawn_chime' },
      );
    } else if (nextState.phase === 'hunter_revenge') {
      const hunterId = nextState.pendingHunterIds[0];
      const hunterName = nextState.players.find((p) => p.id === hunterId)?.name ?? 'Caçador';
      void narrator.speak(buildHunterRevengeSpeech(hunterName), { sfxBefore: 'heartbeat' });
    }
  }

  function announcePassNightTurn(nextState: GameState, isFirstTurn: boolean) {
    if (nextState.phase === 'night_step' && nextState.currentPassTurn) {
      const currentPlayer = nextState.players.find(
        (p) => p.id === nextState.currentPassTurn?.playerId,
      );
      const nextPlayerId = nextState.passTurnQueue[nextState.passTurnIndex + 1];
      const nextPlayer = nextPlayerId
        ? nextState.players.find((p) => p.id === nextPlayerId)
        : undefined;
      void narrator.speak(
        buildPassTurnSpeech(currentPlayer?.name ?? 'próximo jogador', isFirstTurn),
        {
          prefetchNextText: nextPlayer ? buildPassTurnSpeech(nextPlayer.name, false) : undefined,
        },
      );
      return;
    }

    announceNightStep(nextState);
  }

  function handleTransitionToNightIntro(nextState: GameState) {
    setMatchState(nextState);
    if (nextState.phase === 'night_intro') {
      void narrator.speak(buildNightIntroSpeech(nextState.round, nextState.config.mode), {
        sfxBefore: 'night_howl',
      });
    }
  }

  function handleStartNightSteps() {
    if (!matchState) return;
    setReorderModalOpen(false);
    const nextState = startNight(matchState);
    setMatchState(nextState);
    if (nextState.config.mode === 'passar_celular') {
      announcePassNightTurn(nextState, true);
      return;
    }
    announceNightStep(nextState);
  }

  function handleSubmitNightStep(submission: NightStepSubmission) {
    if (!matchState) return;
    const prevStep = matchState.currentNightStep?.step;
    const nextState = submitNightStep(matchState, submission);
    setMatchState(nextState);

    if (prevStep && nextState.phase === 'night_step' && nextState.currentNightStep) {
      const sleepLine = buildNightSleepSpeech(prevStep);
      const wakeLine = buildNightStepSpeech({
        step: nextState.currentNightStep.step,
        round: nextState.round,
      });
      void narrator.speak(`${sleepLine} ${wakeLine}`);
      return;
    }

    announceNightStep(nextState);
  }

  function handleSubmitPassNightTurn(submission: PassNightTurnSubmission) {
    if (!matchState) return;
    const nextState = submitPassNightTurn(matchState, submission);
    setMatchState(nextState);
    announcePassNightTurn(nextState, false);
  }

  function handleStartDebate() {
    if (!matchState) return;
    const nextState = startDebate(matchState);
    setMatchState(nextState);
    void narrator.speak(buildDebateStartSpeech(nextState.config.debateSeconds / 60));
  }

  function handleStartVoting() {
    if (!matchState) return;
    const nextState = startVoting(matchState);
    setMatchState(nextState);
    narrator.playSfx('heartbeat');
  }

  function handleSubmitVote(targetId: string | null) {
    if (!matchState) return;
    const target = targetId ? matchState.players.find((p) => p.id === targetId) : undefined;
    const nextState = submitDayVote(matchState, targetId);
    setMatchState(nextState);

    if (nextState.phase === 'game_over') {
      return;
    }

    const voteSpeech = buildVoteEliminationSpeech({
      eliminatedName: target?.name ?? null,
      roleName:
        matchState.config.revealVotedRole && target
          ? getRoleDefinition(target.currentRole).name
          : undefined,
    });

    if (nextState.phase === 'hunter_revenge') {
      const hunterId = nextState.pendingHunterIds[0];
      const hunterName = nextState.players.find((p) => p.id === hunterId)?.name ?? 'Caçador';
      void narrator.speak(`${voteSpeech} ${buildHunterRevengeSpeech(hunterName)}`, {
        sfxBefore: 'elimination',
      });
      return;
    }

    void narrator.speak(
      `${voteSpeech} ${buildNightIntroSpeech(nextState.round, nextState.config.mode)}`,
      {
        sfxBefore: target ? 'elimination' : 'night_howl',
      },
    );
  }

  function handleSubmitHunterShot(targetId: string) {
    if (!matchState) return;
    const target = matchState.players.find((p) => p.id === targetId);
    const nextState = submitHunterShot(matchState, targetId);
    setMatchState(nextState);

    if (nextState.phase === 'game_over') return;

    if (nextState.phase === 'dawn_report' && nextState.dawnReport) {
      announceNightStep(nextState);
    } else if (nextState.phase === 'night_intro') {
      const shotRoleNote =
        nextState.config.revealDeadRole && target
          ? ` Seu papel revelado é ${getRoleDefinition(target.currentRole).name}.`
          : '';
      void narrator.speak(
        `O último tiro do Caçador atingiu ${target?.name ?? 'um sobrevivente'}.${shotRoleNote} ${buildNightIntroSpeech(nextState.round, nextState.config.mode)}`,
        { sfxBefore: 'elimination' },
      );
    }
  }

  function handleCycleRate() {
    const steps = [0.9, 1.0, 1.15, 1.3];
    const currentIdx = steps.findIndex((r) => Math.abs(r - narrationState.rate) < 0.05);
    const nextRate = steps[(currentIdx + 1) % steps.length] ?? 1.0;
    narrator.setRate(nextRate);
    persistAudioPrefs({ rate: nextRate });
  }

  const avatarEditingPlayer = avatarPickerPlayerId
    ? players.find((p) => p.id === avatarPickerPlayerId)
    : undefined;

  function openSetupCatalog(initialScope: CatalogScope) {
    setCatalogModal({
      open: true,
      initialScope,
      deck,
    });
  }

  function openMatchCatalog() {
    if (!matchState) return;
    setCatalogModal({
      open: true,
      initialScope: 'match',
      deck: deriveDeckFromPlayers(matchState.players),
    });
  }

  if (standaloneCatalog.open) {
    return (
      <RoleCatalogView
        isOpen
        standalone
        initialScope={standaloneCatalog.scope}
        matchDeck={standaloneCatalog.deck}
        onOpenGame={() => {
          if (typeof window !== 'undefined' && window.history?.replaceState) {
            window.history.replaceState({}, '', window.location.pathname);
          }
          setStandaloneCatalog({ open: false, scope: 'all', deck: null });
        }}
      />
    );
  }

  return (
    <div className="min-h-dvh overflow-x-hidden bg-[#080B13] text-slate-100">
      <div className="mx-auto min-h-dvh max-w-lg">
        {!matchState && (
          <SetupScreen
            players={players}
            savedPlayers={savedPlayers}
            lastRosterIds={lastRosterIds}
            savedPhotos={savedPhotos}
            presetId={presetId}
            deck={deck}
            mode={mode}
            debateSeconds={debateSeconds}
            revealVotedRole={revealVotedRole}
            revealDeadRole={revealDeadRole}
            narration={narrationState}
            onAddPlayer={handleAddPlayer}
            onUpdatePlayerName={handleUpdatePlayerName}
            onRemovePlayer={handleRemovePlayer}
            onReorderPlayers={handleReorderSetupPlayers}
            onFillToTen={handleFillToTen}
            onLoadLastRoster={handleLoadLastRoster}
            onAddSavedPlayer={handleAddSavedPlayer}
            onDeleteSavedPlayer={handleDeleteSavedPlayer}
            onOpenAvatarPicker={(id) => setAvatarPickerPlayerId(id)}
            onSelectPreset={handleSelectPreset}
            onUpdateRoleCount={handleUpdateRoleCount}
            onAutoAdaptDeck={handleAutoAdaptDeck}
            onChangeMode={setMode}
            onChangeDebateSeconds={setDebateSeconds}
            onToggleRevealVotedRole={setRevealVotedRole}
            onToggleRevealDeadRole={setRevealDeadRole}
            onChangeBackend={(backend: TtsBackend) => {
              narrator.setBackend(backend);
              persistAudioPrefs({ backend });
            }}
            onChangePiperVoice={(voiceId: PiperVoiceId) => {
              void narrator.setPiperVoice(voiceId);
              persistAudioPrefs({ piperVoiceId: voiceId });
            }}
            onDownloadPiperVoice={(voiceId: PiperVoiceId) => {
              void narrator.downloadPiperVoice(voiceId);
            }}
            onRemovePiperVoice={(voiceId: PiperVoiceId) => narrator.removePiperVoice(voiceId)}
            onClearAllPiperCache={() => narrator.clearAllPiperCache()}
            onPreviewAmbienceVolume={handlePreviewAmbienceVolume}
            onStopAmbiencePreview={handleStopAmbiencePreview}
            onToggleSfx={(enabled) => {
              narrator.setSfxEnabled(enabled);
              persistAudioPrefs({ sfxEnabled: enabled });
            }}
            onTestNarrator={handleTestNarrator}
            webSpeechDiagnostics={narrator.getWebSpeechDiagnostics()}
            onOpenEncyclopedia={() => openSetupCatalog('all')}
            onOpenShareDeckCatalog={() => openSetupCatalog('match')}
            onStartMatch={() => startMatchNow(players)}
          />
        )}

        {matchState?.phase === 'role_reveal' && (
          <RoleRevealScreen
            state={matchState}
            onConfirmPlayerRevealed={() => handleTransitionToNightIntro(markRoleRevealed(matchState))}
            onModeratorSkipToNight={() =>
              handleTransitionToNightIntro(revealAllRolesForModerator(matchState))
            }
            onOpenMatchCatalog={openMatchCatalog}
            onCancelMatch={() => {
              narrator.stopSpeech();
              setMatchState(null);
            }}
          />
        )}

        {(matchState?.phase === 'night_intro' || matchState?.phase === 'night_step') && (
          <NightScreen
            state={matchState}
            narration={narrationState}
            onStartNight={handleStartNightSteps}
            onSubmitNightStep={handleSubmitNightStep}
            onSubmitPassNightTurn={handleSubmitPassNightTurn}
            onCancelMatch={() => {
              setReorderModalOpen(false);
              narrator.stopSpeech();
              setMatchState(null);
            }}
            onOpenReorderPlayers={() => setReorderModalOpen(true)}
            onOpenMatchCatalog={openMatchCatalog}
            onRepeatNarration={() => void narrator.repeatLast()}
            onToggleMute={() => narrator.setMuted(!narrationState.muted)}
            onCycleRate={handleCycleRate}
          />
        )}

        {(matchState?.phase === 'dawn_report' ||
          matchState?.phase === 'hunter_revenge' ||
          matchState?.phase === 'day_debate' ||
          matchState?.phase === 'day_vote') && (
          <DawnAndDayScreen
            state={matchState}
            narration={narrationState}
            onStartDebate={handleStartDebate}
            onStartVoting={handleStartVoting}
            onSubmitVote={handleSubmitVote}
            onSubmitHunterShot={handleSubmitHunterShot}
            onDebateThirtySecondsLeft={() => void narrator.speak(buildDebateWarningSpeech())}
            onDebateTimeUp={() =>
              void narrator.speak(buildDebateTimeUpSpeech(), { sfxBefore: 'timer_alarm' })
            }
            onDebateAlarmPulse={() => narrator.playSfx('timer_alarm')}
            onOpenEncyclopedia={openMatchCatalog}
            onOpenMatchCatalog={openMatchCatalog}
            onOpenReorderPlayers={() => setReorderModalOpen(true)}
            onRepeatNarration={() => void narrator.repeatLast()}
            onToggleMute={() => narrator.setMuted(!narrationState.muted)}
            onCycleRate={handleCycleRate}
          />
        )}

        {matchState?.phase === 'game_over' && (
          <GameOverScreen
            state={matchState}
            narration={narrationState}
            onPlayAgainSameRoster={() => startMatchNow(players)}
            onOpenMatchCatalog={openMatchCatalog}
            onBackToSetup={() => {
              setReorderModalOpen(false);
              narrator.stopSpeech();
              setMatchState(null);
            }}
            onRepeatNarration={() => void narrator.repeatLast()}
            onToggleMute={() => narrator.setMuted(!narrationState.muted)}
            onCycleRate={handleCycleRate}
          />
        )}
      </div>

      <ReorderPlayersModal
        isOpen={reorderModalOpen && Boolean(matchState)}
        players={matchState ? getAlivePlayers(matchState) : []}
        onReorder={handleReorderMatchPlayers}
        onClose={() => setReorderModalOpen(false)}
      />

      {avatarEditingPlayer && (
        <AvatarPickerModal
          key={avatarEditingPlayer.id}
          isOpen
          playerName={avatarEditingPlayer.name}
          initialAvatar={avatarEditingPlayer.avatar}
          savedPhotos={savedPhotos}
          onSelect={handleSelectAvatar}
          onSavePhoto={handleSavePhoto}
          onDeletePhoto={handleDeletePhoto}
          onClose={() => setAvatarPickerPlayerId(null)}
        />
      )}

      <RoleCatalogView
        isOpen={catalogModal.open}
        initialScope={catalogModal.initialScope}
        matchDeck={catalogModal.deck}
        onClose={() => setCatalogModal((prev) => ({ ...prev, open: false }))}
      />
    </div>
  );
}
