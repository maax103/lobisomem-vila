import { BookOpen, RotateCcw, Settings2, Trophy } from 'lucide-react';
import type { GameState } from '../../domain/api';
import { getRoleDefinition } from '../../domain/impl/roles';
import type { NarrationPlaybackState } from '../../narration/api';
import { BottomActionBar } from './BottomActionBar';
import { NarratorBar } from './NarratorBar';
import { PlayerAvatarBadge } from './PlayerAvatarBadge';

interface GameOverScreenProps {
  state: GameState;
  narration: NarrationPlaybackState;
  onPlayAgainSameRoster: () => void;
  onOpenMatchCatalog?: () => void;
  onBackToSetup: () => void;
  onRepeatNarration: () => void;
  onToggleMute: () => void;
  onCycleRate: () => void;
}

export function GameOverScreen({
  state,
  narration,
  onPlayAgainSameRoster,
  onOpenMatchCatalog,
  onBackToSetup,
  onRepeatNarration,
  onToggleMute,
  onCycleRate,
}: GameOverScreenProps) {
  const winner = state.winner;
  const winnerSet = new Set(winner?.winnerPlayerIds ?? []);

  return (
    <div className="flex min-h-dvh flex-col justify-between gap-5 px-4 pt-4 pb-40">
      <NarratorBar
        narration={narration}
        onRepeat={onRepeatNarration}
        onToggleMute={onToggleMute}
        onCycleRate={onCycleRate}
      />

      <div className="rounded-3xl border border-amber-400/50 bg-gradient-to-b from-amber-500/20 to-[#111726] p-6 text-center shadow-xl">
        <Trophy className="mx-auto h-12 w-12 text-amber-300" />
        <h1 className="mt-2.5 text-2xl font-black text-white" data-testid="winner-title">
          {winner?.title ?? 'Fim de Partida'}
        </h1>
        <p className="mt-2 text-xs text-slate-200 leading-relaxed">{winner?.reason}</p>
      </div>

      {/* Revelação de todos os papéis */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2 px-0.5">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400">
            Papéis Revelados
          </h2>
          {onOpenMatchCatalog && (
            <button
              type="button"
              onClick={onOpenMatchCatalog}
              data-testid="in-game-catalog-btn"
              className="flex shrink-0 whitespace-nowrap items-center gap-1.5 rounded-lg border border-slate-700 bg-[#111726] px-2.5 py-1 text-[11px] font-semibold text-amber-300 hover:border-amber-400/50"
            >
              <BookOpen className="h-3.5 w-3.5 shrink-0" />
              Papéis da Partida
            </button>
          )}
        </div>
        <div className="space-y-2.5">
          {state.players.map((p) => {
            const initDef = getRoleDefinition(p.initialRole);
            const curDef = getRoleDefinition(p.currentRole);
            const won = winnerSet.has(p.id);
            const roleChanged = p.initialRole !== p.currentRole;

            return (
              <div
                key={p.id}
                className={`flex items-center justify-between gap-2.5 rounded-2xl border p-3.5 ${
                  won
                    ? 'border-amber-400/40 bg-amber-400/10'
                    : 'border-slate-800 bg-[#111726]'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <PlayerAvatarBadge
                    avatar={p.avatar}
                    name={p.name}
                    size="sm"
                    alive={p.alive}
                    badgeText={won ? '★' : undefined}
                  />
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-white truncate">
                      {p.name}{' '}
                      {p.isLover && <span title="Amante">💘</span>}
                      {p.inCult && p.currentRole !== 'lider_culto' && <span title="No culto">🕯️</span>}
                    </p>
                    <p className="text-[11px] text-slate-400 truncate">
                      {p.alive ? 'Sobreviveu' : p.eliminationCause ?? 'Eliminado'}
                    </p>
                  </div>
                </div>

                <div className="text-right shrink-0">
                  <span className="text-xs font-bold text-amber-200">
                    {curDef.emoji} {curDef.name}
                  </span>
                  {roleChanged && (
                    <p className="text-[10px] text-slate-400">
                      era {initDef.name}
                    </p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Linha do tempo */}
      <div className="rounded-2xl border border-slate-800 bg-[#111726] p-4 space-y-1.5">
        <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400">
          Linha do Tempo
        </h2>
        <div className="max-h-40 overflow-y-auto space-y-1">
          {state.events.map((ev) => (
            <p key={ev.id} className="text-xs text-slate-300">
              <span className="font-mono text-[10px] text-amber-300">
                R{ev.round}/{ev.phase === 'noite' ? 'Noite' : 'Dia'}
              </span>{' '}
              — {ev.text}
            </p>
          ))}
        </div>
      </div>

      <BottomActionBar>
        <div className="grid grid-cols-1 gap-2">
          <button
            type="button"
            onClick={onPlayAgainSameRoster}
            data-testid="play-again-btn"
            className="flex w-full min-h-13 items-center justify-center gap-2 rounded-2xl bg-amber-400 px-4 text-sm font-extrabold text-slate-950"
          >
            <RotateCcw className="h-4 w-4" />
            Jogar de Novo com Esta Turma
          </button>
          <button
            type="button"
            onClick={onBackToSetup}
            className="flex w-full min-h-11 items-center justify-center gap-2 rounded-2xl border border-slate-700 bg-[#111726] px-4 text-xs font-bold text-slate-200"
          >
            <Settings2 className="h-4 w-4" />
            Alterar Jogadores / Set de Papéis
          </button>
        </div>
      </BottomActionBar>
    </div>
  );
}
