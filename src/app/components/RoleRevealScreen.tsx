import { useState } from 'react';
import { Eye, EyeOff, Hand, ShieldAlert, Users } from 'lucide-react';
import type { GameState } from '../../domain/api';
import { getRoleDefinition } from '../../domain/impl/roles';
import { PlayerAvatarBadge } from './PlayerAvatarBadge';

interface RoleRevealScreenProps {
  state: GameState;
  onConfirmPlayerRevealed: (options?: { cupidPair?: [string, string] }) => void;
  onModeratorSkipToNight: () => void;
  onCancelMatch: () => void;
}

const FACTION_COLOR = {
  alcateia: 'border-rose-500/50 bg-rose-950/30 text-rose-200',
  vila: 'border-emerald-500/50 bg-emerald-950/30 text-emerald-200',
  neutro: 'border-amber-500/50 bg-amber-950/30 text-amber-200',
} as const;

export function RoleRevealScreen({
  state,
  onConfirmPlayerRevealed,
  onModeratorSkipToNight,
  onCancelMatch,
}: RoleRevealScreenProps) {
  const [holding, setHolding] = useState(false);
  const [toggledOpen, setToggledOpen] = useState(false);
  const [showModOverview, setShowModOverview] = useState(false);
  const [cupidTargets, setCupidTargets] = useState<string[]>([]);

  const player = state.players[state.revealIndex] ?? state.players[0]!;
  const role = getRoleDefinition(player.currentRole);
  const isVisible = holding || toggledOpen;
  const needsCupidChoice =
    state.config.mode === 'passar_celular' &&
    player.currentRole === 'cupido' &&
    !state.players.some((p) => p.isLover);
  const partialCupidSelection = needsCupidChoice && cupidTargets.length === 1;

  function toggleCupidTarget(targetId: string) {
    setCupidTargets((prev) => {
      if (prev.includes(targetId)) {
        return prev.filter((id) => id !== targetId);
      }
      if (prev.length >= 2) {
        return [prev[1]!, targetId];
      }
      return [...prev, targetId];
    });
  }

  function handleNext() {
    if (partialCupidSelection) return;
    const options =
      needsCupidChoice && cupidTargets.length === 2
        ? { cupidPair: [cupidTargets[0]!, cupidTargets[1]!] as [string, string] }
        : undefined;
    setHolding(false);
    setToggledOpen(false);
    setCupidTargets([]);
    onConfirmPlayerRevealed(options);
  }

  return (
    <div className="flex min-h-dvh flex-col justify-between gap-5 px-4 pt-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <span className="text-[11px] font-bold uppercase tracking-wider text-amber-400">
            Distribuição Secreta
          </span>
          <h1 className="mt-0.5 text-lg font-extrabold text-white tabular-nums">
            Jogador {Math.min(state.revealIndex + 1, state.players.length)} de {state.players.length}
          </h1>
        </div>
        <button
          type="button"
          onClick={onCancelMatch}
          className="shrink-0 whitespace-nowrap rounded-xl border border-slate-700 px-3.5 py-2 text-xs font-semibold text-slate-300 hover:bg-slate-800"
        >
          Voltar
        </button>
      </div>

      {state.config.mode === 'moderador' && (
        <div className="my-3 rounded-2xl border border-slate-800 bg-[#111726] p-3">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setShowModOverview((v) => !v)}
              className="flex items-center gap-1.5 text-xs font-semibold text-amber-300"
            >
              <Users className="h-4 w-4" />
              {showModOverview ? 'Ocultar lista do Moderador' : 'Ver lista completa (Moderador)'}
            </button>
            <button
              type="button"
              onClick={onModeratorSkipToNight}
              className="rounded-lg bg-amber-400 px-3 py-1.5 text-xs font-bold text-slate-950"
            >
              Ir direto p/ Noite 1
            </button>
          </div>

          {showModOverview && (
            <div className="mt-3 grid grid-cols-1 gap-1.5 max-h-56 overflow-y-auto">
              {state.players.map((p) => {
                const def = getRoleDefinition(p.currentRole);
                return (
                  <div
                    key={p.id}
                    className="flex items-center justify-between rounded-xl bg-[#080B13] px-3 py-2 text-xs"
                  >
                    <div className="flex items-center gap-2">
                      <PlayerAvatarBadge avatar={p.avatar} name={p.name} size="xs" />
                      <span className="font-semibold text-white">{p.name}</span>
                    </div>
                    <span className="font-bold text-amber-300">
                      {def.emoji} {def.name}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Cartão central do jogador da vez */}
      <div className="flex flex-1 flex-col items-center justify-center">
        <div className="w-full rounded-3xl border border-slate-800 bg-[#111726] p-6 text-center shadow-2xl">
          <div className="flex flex-col items-center">
            <PlayerAvatarBadge avatar={player.avatar} name={player.name} size="xl" />
            <p className="mt-3 text-xs font-semibold uppercase tracking-wider text-slate-400">
              Passe o celular para
            </p>
            <h2 className="text-2xl font-black text-white" data-testid="reveal-player-name">
              {player.name}
            </h2>
            {state.config.mode === 'passar_celular' && (
              <p className="mt-1 text-[11px] text-amber-300/90">
                Modo Olhos Abertos — ninguém precisa fechar os olhos, só proteja a tela.
              </p>
            )}
          </div>

          {!isVisible ? (
            <div className="mt-6 space-y-3">
              <div className="rounded-2xl border border-dashed border-slate-700 bg-[#080B13] p-5">
                <ShieldAlert className="mx-auto h-8 w-8 text-amber-400/80" />
                <p className="mt-2 text-xs text-slate-400">
                  Certifique-se de que ninguém mais está olhando para a tela.
                </p>
              </div>

              <button
                type="button"
                onPointerDown={() => setHolding(true)}
                onPointerUp={() => setHolding(false)}
                onPointerLeave={() => setHolding(false)}
                onPointerCancel={() => setHolding(false)}
                className="flex w-full min-h-14 items-center justify-center gap-2 rounded-2xl bg-amber-400 px-4 text-base font-extrabold text-slate-950 select-none active:scale-[0.98]"
              >
                <Hand className="h-5 w-5" />
                Segure para revelar sua carta
              </button>

              <button
                type="button"
                onClick={() => setToggledOpen(true)}
                data-testid="toggle-reveal-btn"
                className="flex w-full min-h-11 items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-[#080B13] text-xs font-semibold text-slate-300 hover:border-slate-500"
              >
                <Eye className="h-4 w-4" />
                Revelar por toque
              </button>
            </div>
          ) : (
            <div
              className={`mt-6 rounded-2xl border p-5 text-center transition ${FACTION_COLOR[role.faction]}`}
              data-testid="revealed-role-card"
            >
              <div className="text-5xl">{role.emoji}</div>
              <p className="mt-2 text-[11px] font-bold uppercase tracking-widest opacity-80">
                {role.faction === 'alcateia'
                  ? 'Alcateia'
                  : role.faction === 'vila'
                    ? 'Aldeia'
                    : 'Papel Neutro'}
              </p>
              <h3 className="text-2xl font-black text-white">{role.name}</h3>
              <p className="mt-2 text-xs leading-relaxed opacity-95">{role.shortSummary}</p>
              <p className="mt-3 rounded-xl bg-black/30 p-2.5 text-[11px]">
                <strong>À noite:</strong> {role.nightInstruction}
              </p>

              {needsCupidChoice && (
                <div className="mt-4 rounded-xl border border-pink-400/40 bg-black/35 p-3 text-left space-y-2.5">
                  <p className="text-xs font-bold text-pink-200">
                    💘 Escolha agora os 2 Amantes da partida
                  </p>
                  <p className="text-[11px] text-slate-300 leading-relaxed">
                    Assim ambos já descobrem o romance logo no primeiro turno da noite.
                  </p>
                  <div className="grid grid-cols-2 gap-1.5 max-h-40 overflow-y-auto">
                    {state.players
                      .filter((p) => p.alive)
                      .map((candidate) => {
                        const selected = cupidTargets.includes(candidate.id);
                        return (
                          <button
                            key={candidate.id}
                            type="button"
                            onClick={() => toggleCupidTarget(candidate.id)}
                            data-testid={`reveal-cupid-target-${candidate.id}`}
                            className={`flex items-center gap-2 rounded-lg border px-2 py-1.5 text-left text-xs transition ${
                              selected
                                ? 'border-pink-400 bg-pink-500/25 text-white'
                                : 'border-slate-700 bg-[#080B13]/90 text-slate-200'
                            }`}
                          >
                            <PlayerAvatarBadge
                              avatar={candidate.avatar}
                              name={candidate.name}
                              size="xs"
                              selected={selected}
                            />
                            <span className="truncate font-semibold">{candidate.name}</span>
                          </button>
                        );
                      })}
                  </div>
                </div>
              )}

              {toggledOpen && (
                <button
                  type="button"
                  onClick={() => setToggledOpen(false)}
                  className="mt-3 inline-flex items-center gap-1 text-xs underline opacity-80"
                >
                  <EyeOff className="h-3.5 w-3.5" /> Esconder carta
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      <div className="space-y-1.5">
        {partialCupidSelection && (
          <p className="text-center text-xs text-pink-300">
            Selecione o 2º Amante ou toque novamente para limpar a escolha do Cupido.
          </p>
        )}
        <button
          type="button"
          disabled={partialCupidSelection}
          onClick={handleNext}
          data-testid="confirm-reveal-next-btn"
          className="w-full min-h-14 rounded-2xl border border-slate-700 bg-[#111726] px-5 py-3.5 text-sm font-bold leading-snug text-white hover:border-amber-400 disabled:opacity-40"
        >
          {state.revealIndex + 1 >= state.players.length
            ? 'Todos viram! Começar Noite 1'
            : 'Já memorizei • Passar para o próximo'}
        </button>
      </div>
    </div>
  );
}
