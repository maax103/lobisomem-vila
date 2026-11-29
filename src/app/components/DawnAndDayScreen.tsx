import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpDown,
  BellOff,
  BellRing,
  BookOpen,
  Crosshair,
  Pause,
  Play,
  Plus,
  Skull,
  Sun,
  Vote,
} from 'lucide-react';
import type { GameState } from '../../domain/api';
import { getAlivePlayers } from '../../domain/impl/engine';
import { getRoleDefinition } from '../../domain/impl/roles';
import type { NarrationPlaybackState } from '../../narration/api';
import { BottomActionBar } from './BottomActionBar';
import { NarratorBar } from './NarratorBar';
import { PlayerAvatarBadge } from './PlayerAvatarBadge';

interface DawnAndDayScreenProps {
  state: GameState;
  narration: NarrationPlaybackState;
  onStartDebate: () => void;
  onStartVoting: () => void;
  onSubmitVote: (targetPlayerId: string | null) => void;
  onSubmitHunterShot: (targetPlayerId: string) => void;
  onDebateThirtySecondsLeft: () => void;
  onDebateTimeUp: () => void;
  onDebateAlarmPulse: () => void;
  onOpenEncyclopedia: () => void;
  onOpenMatchCatalog?: () => void;
  onOpenReorderPlayers?: () => void;
  onRepeatNarration: () => void;
  onToggleMute: () => void;
  onCycleRate: () => void;
}

function formatTimer(totalSeconds: number): string {
  const min = Math.floor(totalSeconds / 60);
  const sec = totalSeconds % 60;
  return `${String(min).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
}

function HunterRevengeView({
  state,
  narration,
  onSubmitHunterShot,
  onRepeatNarration,
  onToggleMute,
  onCycleRate,
}: Pick<
  DawnAndDayScreenProps,
  'state' | 'narration' | 'onSubmitHunterShot' | 'onRepeatNarration' | 'onToggleMute' | 'onCycleRate'
>) {
  const [hunterTargetId, setHunterTargetId] = useState<string | null>(null);
  const alivePlayers = getAlivePlayers(state);
  const hunterId = state.pendingHunterIds[0];
  const hunter = state.players.find((p) => p.id === hunterId);

  return (
    <div className="flex min-h-dvh flex-col justify-between gap-4 px-4 pt-4 pb-28">
      <NarratorBar
        narration={narration}
        onRepeat={onRepeatNarration}
        onToggleMute={onToggleMute}
        onCycleRate={onCycleRate}
      />

      <div className="my-4 flex-1 space-y-4">
        <div className="rounded-3xl border border-amber-500/50 bg-amber-950/30 p-5 text-center space-y-2">
          <Crosshair className="mx-auto h-10 w-10 text-amber-400" />
          <h1 className="text-2xl font-black text-white">Último Tiro do Caçador</h1>
          <p className="text-xs text-amber-100">
            <strong>{hunter?.name ?? 'O Caçador'}</strong> foi eliminado e pode levar 1 sobrevivente junto!
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2">
          {alivePlayers.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setHunterTargetId(p.id)}
              data-testid={`hunter-target-${p.id}`}
              className={`flex items-center gap-2.5 rounded-2xl border p-2.5 text-left ${
                hunterTargetId === p.id
                  ? 'border-rose-400 bg-rose-500/20'
                  : 'border-slate-800 bg-[#111726]'
              }`}
            >
              <PlayerAvatarBadge
                avatar={p.avatar}
                name={p.name}
                size="sm"
                selected={hunterTargetId === p.id}
              />
              <span className="text-xs font-bold text-white truncate">{p.name}</span>
            </button>
          ))}
        </div>
      </div>

      <BottomActionBar>
        <button
          type="button"
          disabled={!hunterTargetId}
          onClick={() => hunterTargetId && onSubmitHunterShot(hunterTargetId)}
          data-testid="confirm-hunter-shot-btn"
          className="w-full min-h-14 rounded-2xl bg-rose-500 px-4 text-sm font-extrabold text-white disabled:opacity-40"
        >
          Disparar Último Tiro
        </button>
      </BottomActionBar>
    </div>
  );
}

function DayDebateView({
  state,
  narration,
  onStartVoting,
  onDebateThirtySecondsLeft,
  onDebateTimeUp,
  onDebateAlarmPulse,
  onOpenEncyclopedia,
  onOpenMatchCatalog,
  onOpenReorderPlayers,
  onRepeatNarration,
  onToggleMute,
  onCycleRate,
}: Pick<
  DawnAndDayScreenProps,
  | 'state'
  | 'narration'
  | 'onStartVoting'
  | 'onDebateThirtySecondsLeft'
  | 'onDebateTimeUp'
  | 'onDebateAlarmPulse'
  | 'onOpenEncyclopedia'
  | 'onOpenMatchCatalog'
  | 'onOpenReorderPlayers'
  | 'onRepeatNarration'
  | 'onToggleMute'
  | 'onCycleRate'
>) {
  const [secondsLeft, setSecondsLeft] = useState(state.config.debateSeconds);
  const [timerRunning, setTimerRunning] = useState(true);
  const [alarmDismissed, setAlarmDismissed] = useState(false);
  const warnedRef = useRef(false);
  const timeUpTriggeredRef = useRef(false);
  const alivePlayers = getAlivePlayers(state);

  const effectiveRunning = timerRunning && secondsLeft > 0;
  const timeExpired = secondsLeft === 0;
  const alarmRinging = timeExpired && !alarmDismissed;

  useEffect(() => {
    if (!effectiveRunning) return;
    const interval = window.setInterval(() => {
      setSecondsLeft((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearInterval(interval);
  }, [effectiveRunning]);

  useEffect(() => {
    if (secondsLeft === 30 && effectiveRunning && !warnedRef.current) {
      warnedRef.current = true;
      onDebateThirtySecondsLeft();
    }
    if (secondsLeft === 0 && !timeUpTriggeredRef.current) {
      timeUpTriggeredRef.current = true;
      onDebateTimeUp();
      try {
        if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
          navigator.vibrate([280, 140, 280, 140, 420]);
        }
      } catch {
        // ignora em dispositivos sem vibração
      }
    }
  }, [secondsLeft, effectiveRunning, onDebateThirtySecondsLeft, onDebateTimeUp]);

  useEffect(() => {
    if (!alarmRinging) return;
    let pulses = 0;
    const alarmInterval = window.setInterval(() => {
      pulses += 1;
      onDebateAlarmPulse();
      if (pulses >= 2) {
        window.clearInterval(alarmInterval);
        setAlarmDismissed(true);
      }
    }, 2400);
    return () => window.clearInterval(alarmInterval);
  }, [alarmRinging, onDebateAlarmPulse]);

  return (
    <div className="flex min-h-dvh flex-col justify-between gap-4 px-4 pt-4 pb-28">
      <div className="space-y-3">
        <NarratorBar
          narration={narration}
          onRepeat={onRepeatNarration}
          onToggleMute={onToggleMute}
          onCycleRate={onCycleRate}
        />
        <div className="flex items-center justify-between px-1">
          <span className="text-xs font-bold uppercase tracking-wider text-amber-300 tabular-nums">
            Dia {state.round} • Debate
          </span>
          <button
            type="button"
            onClick={onOpenMatchCatalog ?? onOpenEncyclopedia}
            data-testid="in-game-catalog-btn"
            className="flex shrink-0 whitespace-nowrap items-center gap-1.5 rounded-lg border border-slate-700 bg-[#111726] px-2.5 py-1.5 text-xs font-semibold text-amber-300 hover:border-amber-400/50"
          >
            <BookOpen className="h-3.5 w-3.5" />
            Papéis da Partida
          </button>
        </div>
      </div>

      <div className="flex-1 space-y-4">
        <div
          className={`rounded-3xl border p-6 text-center transition ${
            alarmRinging
              ? 'border-rose-400 bg-rose-950/35 shadow-[0_0_32px_rgba(244,63,94,0.28)] animate-pulse'
              : timeExpired
                ? 'border-rose-500/50 bg-rose-950/25'
                : 'border-slate-800 bg-[#111726]'
          }`}
        >
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Tempo de discussão
          </p>
          <div
            className={`mt-2 font-mono text-6xl font-black tracking-tight tabular-nums ${
              secondsLeft <= 30 ? 'text-rose-400' : 'text-white'
            }`}
            data-testid="debate-timer"
          >
            {formatTimer(secondsLeft)}
          </div>

          {timeExpired && (
            <div
              data-testid="debate-alarm-banner"
              role="alert"
              className="mt-4 flex flex-col items-center gap-2 rounded-2xl border border-rose-400/60 bg-rose-950/60 px-4 py-3 text-rose-100"
            >
              <div className="flex items-center gap-2 text-sm font-extrabold text-white">
                <BellRing className="h-4 w-4 shrink-0 text-amber-300" />
                <span>Tempo esgotado! Hora da votação.</span>
              </div>
              {alarmRinging && (
                <button
                  type="button"
                  onClick={() => setAlarmDismissed(true)}
                  data-testid="dismiss-debate-alarm-btn"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-rose-500 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-rose-400"
                >
                  <BellOff className="h-3.5 w-3.5 shrink-0" />
                  Silenciar alarme
                </button>
              )}
            </div>
          )}

          <div className="mt-5 flex items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={() => setSecondsLeft((s) => Math.max(0, s - 30))}
              data-testid="debate-minus-30s-btn"
              className="rounded-xl border border-slate-700 bg-[#080B13] px-3.5 py-2 text-xs font-bold text-slate-200 tabular-nums"
            >
              -30s
            </button>
            <button
              type="button"
              onClick={() => setTimerRunning((v) => !v)}
              disabled={timeExpired}
              className="flex items-center gap-1.5 rounded-xl bg-slate-800 px-4 py-2 text-xs font-bold text-white disabled:opacity-40"
            >
              {effectiveRunning ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              {effectiveRunning ? 'Pausar' : 'Retomar'}
            </button>
            <button
              type="button"
              onClick={() => {
                setAlarmDismissed(false);
                warnedRef.current = false;
                timeUpTriggeredRef.current = false;
                setTimerRunning(true);
                setSecondsLeft((s) => s + 60);
              }}
              data-testid="debate-plus-1m-btn"
              className="flex items-center gap-1 rounded-xl border border-slate-700 bg-[#080B13] px-3.5 py-2 text-xs font-bold text-slate-200 tabular-nums"
            >
              <Plus className="h-3.5 w-3.5" />1 min
            </button>
          </div>
        </div>

        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2 px-0.5">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-400 tabular-nums">
              Sobreviventes ({alivePlayers.length}/{state.players.length})
            </p>
            {onOpenReorderPlayers && alivePlayers.length >= 2 && (
              <button
                type="button"
                onClick={onOpenReorderPlayers}
                data-testid="debate-reorder-players-btn"
                className="flex shrink-0 items-center gap-1 rounded-lg border border-slate-700 bg-[#111726] px-2.5 py-1 text-[11px] font-semibold text-amber-300 hover:border-amber-400/60"
              >
                <ArrowUpDown className="h-3 w-3 shrink-0" />
                Ordenar roda
              </button>
            )}
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            {state.players.map((p) => (
              <div
                key={p.id}
                className={`flex items-center gap-2.5 rounded-2xl border p-3 ${
                  p.alive
                    ? 'border-slate-800 bg-[#111726]'
                    : 'border-slate-800/40 bg-[#080B13] opacity-55'
                }`}
              >
                <PlayerAvatarBadge avatar={p.avatar} name={p.name} size="sm" alive={p.alive} />
                <div className="min-w-0">
                  <p className={`text-xs font-bold truncate ${p.alive ? 'text-white' : 'line-through text-slate-400'}`}>
                    {p.name}
                  </p>
                  {!p.alive && <p className="text-[10px] text-rose-300 truncate">Eliminado</p>}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <BottomActionBar>
        <button
          type="button"
          onClick={onStartVoting}
          data-testid="go-to-vote-btn"
          className="flex w-full min-h-14 items-center justify-center gap-2 rounded-2xl bg-amber-400 px-5 text-base font-extrabold text-slate-950 shadow-lg hover:bg-amber-300"
        >
          <Vote className="h-5 w-5" />
          Encerrar Debate e Votar
        </button>
      </BottomActionBar>
    </div>
  );
}

function DayVoteView({
  state,
  narration,
  onSubmitVote,
  onOpenMatchCatalog,
  onRepeatNarration,
  onToggleMute,
  onCycleRate,
}: Pick<
  DawnAndDayScreenProps,
  'state' | 'narration' | 'onSubmitVote' | 'onOpenMatchCatalog' | 'onRepeatNarration' | 'onToggleMute' | 'onCycleRate'
>) {
  const [voteMode, setVoteMode] = useState<'direct' | 'ballot'>('direct');
  const [selectedVoteTarget, setSelectedVoteTarget] = useState<string | null>(null);
  const [ballots, setBallots] = useState<Record<string, string>>({});

  const alivePlayers = getAlivePlayers(state);

  const ballotTally = useMemo(() => {
    const counts = new Map<string, number>();
    for (const voter of alivePlayers) {
      const targetId = ballots[voter.id];
      if (!targetId) continue;
      const weight = voter.currentRole === 'prefeito' ? 2 : 1;
      counts.set(targetId, (counts.get(targetId) ?? 0) + weight);
    }
    let leaderId: string | null = null;
    let leaderVotes = 0;
    let tied = false;
    for (const [targetId, total] of counts.entries()) {
      if (total > leaderVotes) {
        leaderVotes = total;
        leaderId = targetId;
        tied = false;
      } else if (total === leaderVotes && total > 0) {
        tied = true;
      }
    }
    return { leaderId, leaderVotes, tied };
  }, [alivePlayers, ballots]);

  const effectiveTarget = voteMode === 'direct' ? selectedVoteTarget : ballotTally.leaderId;

  return (
    <div className="flex min-h-dvh flex-col justify-between gap-4 px-4 pt-4 pb-40">
      <div className="space-y-3">
        <NarratorBar
          narration={narration}
          onRepeat={onRepeatNarration}
          onToggleMute={onToggleMute}
          onCycleRate={onCycleRate}
        />

        <div className="rounded-2xl border border-slate-800 bg-[#111726] p-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-amber-400 tabular-nums">
                Dia {state.round}
              </p>
              <h1 className="mt-0.5 text-xl font-black text-white">Votação da Vila</h1>
            </div>
            {onOpenMatchCatalog && (
              <button
                type="button"
                onClick={onOpenMatchCatalog}
                data-testid="in-game-catalog-btn"
                className="flex shrink-0 whitespace-nowrap items-center gap-1.5 rounded-lg border border-slate-700 bg-[#080B13] px-2.5 py-1.5 text-[11px] font-semibold text-amber-300 hover:border-amber-400/50"
              >
                <BookOpen className="h-3.5 w-3.5 shrink-0" />
                Papéis da Partida
              </button>
            )}
          </div>
          <p className="mt-1 text-xs text-slate-400 leading-relaxed">
            Escolha quem será eliminado pela roda ou pule a votação caso haja empate/acordo.
          </p>
          {state.config.revealVotedRole && (
            <p
              className="mt-2 rounded-xl border border-amber-400/40 bg-amber-400/10 px-3 py-1.5 text-[11px] font-semibold text-amber-200"
              data-testid="vote-reveal-rule-badge"
            >
              Regra da mesa: o papel de quem for votado será revelado.
            </p>
          )}

          <div className="mt-3.5 grid grid-cols-2 gap-1.5 rounded-xl bg-[#080B13] p-1">
            <button
              type="button"
              onClick={() => setVoteMode('direct')}
              className={`rounded-lg py-2 text-xs font-bold ${
                voteMode === 'direct' ? 'bg-amber-400 text-slate-950' : 'text-slate-300'
              }`}
            >
              Escolha Direta
            </button>
            <button
              type="button"
              onClick={() => setVoteMode('ballot')}
              className={`rounded-lg py-2 text-xs font-bold ${
                voteMode === 'ballot' ? 'bg-amber-400 text-slate-950' : 'text-slate-300'
              }`}
            >
              Voto por Jogador
            </button>
          </div>
        </div>
      </div>

      <div className="flex-1 space-y-2.5">
        {voteMode === 'direct' ? (
          <div className="grid grid-cols-2 gap-2.5">
            {alivePlayers.map((p) => {
              const picked = selectedVoteTarget === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setSelectedVoteTarget(picked ? null : p.id)}
                  data-testid={`vote-candidate-${p.id}`}
                  className={`flex items-center gap-2.5 rounded-2xl border p-3 text-left transition ${
                    picked
                      ? 'border-rose-400 bg-rose-500/20'
                      : 'border-slate-800 bg-[#111726] hover:border-slate-600'
                  }`}
                >
                  <PlayerAvatarBadge avatar={p.avatar} name={p.name} size="sm" selected={picked} />
                  <span className="text-xs font-bold text-white truncate">{p.name}</span>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="space-y-2">
            {alivePlayers.map((voter) => (
              <div
                key={voter.id}
                className="flex items-center justify-between gap-2 rounded-2xl border border-slate-800 bg-[#111726] p-2.5"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <PlayerAvatarBadge
                    avatar={voter.avatar}
                    name={voter.name}
                    size="xs"
                    badgeText={
                      state.config.mode === 'moderador' && voter.currentRole === 'prefeito'
                        ? '2x'
                        : undefined
                    }
                  />
                  <span className="text-xs font-bold text-white truncate">{voter.name}</span>
                </div>
                <select
                  value={ballots[voter.id] ?? ''}
                  onChange={(e) =>
                    setBallots((prev) => ({
                      ...prev,
                      [voter.id]: e.target.value,
                    }))
                  }
                  className="max-w-[52%] rounded-xl border border-slate-700 bg-[#080B13] px-2.5 py-2 text-xs text-white"
                  aria-label={`Voto de ${voter.name}`}
                >
                  <option value="">Sem voto</option>
                  {alivePlayers
                    .filter((candidate) => candidate.id !== voter.id)
                    .map((candidate) => (
                      <option key={candidate.id} value={candidate.id}>
                        {candidate.name}
                      </option>
                    ))}
                </select>
              </div>
            ))}

            {ballotTally.leaderId && (
              <p className="rounded-xl border border-slate-700 bg-[#080B13] p-3 text-xs text-slate-200">
                {ballotTally.tied
                  ? `Empate na liderança (${ballotTally.leaderVotes} votos). Use Escolha Direta ou pule.`
                  : `Mais votado: ${state.players.find((p) => p.id === ballotTally.leaderId)?.name} (${ballotTally.leaderVotes} votos)`}
              </p>
            )}
          </div>
        )}
      </div>

      <BottomActionBar>
        <div className="space-y-2">
          <button
            type="button"
            disabled={!effectiveTarget || (voteMode === 'ballot' && ballotTally.tied)}
            onClick={() => effectiveTarget && onSubmitVote(effectiveTarget)}
            data-testid="confirm-vote-eliminate-btn"
            className="flex w-full min-h-13 items-center justify-center gap-2 rounded-2xl bg-rose-500 px-4 text-sm font-extrabold text-white disabled:opacity-40"
          >
            <Skull className="h-4 w-4" />
            Eliminar Selecionado
          </button>

          <button
            type="button"
            onClick={() => onSubmitVote(null)}
            data-testid="skip-vote-btn"
            className="w-full min-h-11 rounded-2xl border border-slate-700 bg-[#111726] px-4 text-xs font-bold text-slate-300 hover:border-slate-500"
          >
            Pular Votação (ninguém eliminado)
          </button>
        </div>
      </BottomActionBar>
    </div>
  );
}

export function DawnAndDayScreen(props: DawnAndDayScreenProps) {
  const { state, narration, onStartDebate, onRepeatNarration, onToggleMute, onCycleRate } = props;

  if (state.phase === 'hunter_revenge') {
    return (
      <HunterRevengeView
        key={`hunter-${state.round}-${state.pendingHunterIds[0] ?? ''}`}
        state={state}
        narration={narration}
        onSubmitHunterShot={props.onSubmitHunterShot}
        onRepeatNarration={onRepeatNarration}
        onToggleMute={onToggleMute}
        onCycleRate={onCycleRate}
      />
    );
  }

  if (state.phase === 'day_debate') {
    return (
      <DayDebateView
        key={`debate-${state.round}`}
        state={state}
        narration={narration}
        onStartVoting={props.onStartVoting}
        onDebateThirtySecondsLeft={props.onDebateThirtySecondsLeft}
        onDebateTimeUp={props.onDebateTimeUp}
        onDebateAlarmPulse={props.onDebateAlarmPulse}
        onOpenEncyclopedia={props.onOpenEncyclopedia}
        onOpenMatchCatalog={props.onOpenMatchCatalog}
        onOpenReorderPlayers={props.onOpenReorderPlayers}
        onRepeatNarration={onRepeatNarration}
        onToggleMute={onToggleMute}
        onCycleRate={onCycleRate}
      />
    );
  }

  if (state.phase === 'day_vote') {
    return (
      <DayVoteView
        key={`vote-${state.round}`}
        state={state}
        narration={narration}
        onSubmitVote={props.onSubmitVote}
        onOpenMatchCatalog={props.onOpenMatchCatalog}
        onRepeatNarration={onRepeatNarration}
        onToggleMute={onToggleMute}
        onCycleRate={onCycleRate}
      />
    );
  }

  const report = state.dawnReport;
  const deadPlayers = (report?.deadPlayerIds ?? [])
    .map((id) => state.players.find((p) => p.id === id))
    .filter((p): p is NonNullable<typeof p> => Boolean(p));

  return (
    <div className="flex min-h-dvh flex-col justify-between gap-4 px-4 pt-4 pb-28">
      <div className="space-y-3">
        <NarratorBar
          narration={narration}
          onRepeat={onRepeatNarration}
          onToggleMute={onToggleMute}
          onCycleRate={onCycleRate}
        />
        {props.onOpenMatchCatalog && (
          <div className="flex justify-end">
            <button
              type="button"
              onClick={props.onOpenMatchCatalog}
              data-testid="in-game-catalog-btn"
              className="flex shrink-0 whitespace-nowrap items-center gap-1.5 rounded-lg border border-slate-700 bg-[#111726] px-2.5 py-1.5 text-xs font-semibold text-amber-300 hover:border-amber-400/50"
            >
              <BookOpen className="h-3.5 w-3.5 shrink-0" />
              Papéis da Partida
            </button>
          </div>
        )}
      </div>

      <div className="my-5 flex-1 space-y-4">
        <div className="rounded-3xl border border-amber-400/30 bg-gradient-to-b from-amber-950/35 to-[#111726] p-6 text-center">
          <Sun className="mx-auto h-12 w-12 text-amber-300" />
          <p className="mt-2 text-xs font-bold uppercase tracking-widest text-amber-300">
            Dia {state.round}
          </p>
          <h1 className="mt-1 text-2xl font-black text-white">Amanhecer na Vila</h1>
          <p className="mt-2 text-xs text-slate-300">
            {deadPlayers.length === 0
              ? 'Todos sobrevivem para debater hoje.'
              : `${deadPlayers.length} jogador(es) não resistiram à noite.`}
          </p>
          {state.config.revealDeadRole && (
            <p
              className="mt-3 rounded-xl border border-amber-400/40 bg-amber-400/10 px-3 py-1.5 text-[11px] font-semibold text-amber-200"
              data-testid="dawn-reveal-rule-badge"
            >
              Regra da mesa: o papel de quem morreu será revelado.
            </p>
          )}
        </div>

        {deadPlayers.length > 0 && (
          <div className="space-y-2">
            {deadPlayers.map((dead) => {
              const role = getRoleDefinition(dead.currentRole);
              return (
                <div
                  key={dead.id}
                  data-testid={`dead-player-card-${dead.id}`}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-rose-500/40 bg-rose-950/20 p-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <PlayerAvatarBadge
                      avatar={dead.avatar}
                      name={dead.name}
                      size="md"
                      alive={false}
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-white truncate">{dead.name}</p>
                      <p className="text-xs text-rose-200 leading-snug break-words">
                        {dead.eliminationCause ?? 'Eliminado'}
                      </p>
                    </div>
                  </div>
                  {state.config.revealDeadRole && (
                    <span
                      data-testid={`dead-player-role-${dead.id}`}
                      className="shrink-0 rounded-xl bg-black/40 px-2.5 py-1 text-xs font-semibold text-slate-200"
                    >
                      {role.emoji} {role.name}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {report && report.events.length > 0 && (
          <div className="rounded-2xl border border-slate-800 bg-[#111726] p-4 space-y-1.5">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Resumo da madrugada
            </p>
            {report.events.map((line, i) => (
              <p key={i} className="text-xs text-slate-200">
                • {line}
              </p>
            ))}
          </div>
        )}
      </div>

      <BottomActionBar>
        <button
          type="button"
          onClick={onStartDebate}
          data-testid="open-debate-btn"
          className="w-full min-h-14 rounded-2xl bg-amber-400 px-5 text-base font-extrabold text-slate-950 shadow-lg hover:bg-amber-300"
        >
          Abrir Debate na Roda
        </button>
      </BottomActionBar>
    </div>
  );
}
