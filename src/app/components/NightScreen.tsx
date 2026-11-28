import { useState } from 'react';
import { Check, Eye, Moon, Shield, Sparkles } from 'lucide-react';
import type { GameState, NightStepState, NightStepSubmission, PlayerState } from '../../domain/api';
import { getAlivePlayers } from '../../domain/impl/engine';
import { isPackWolfRole } from '../../domain/impl/roles';
import type { NarrationPlaybackState } from '../../narration/api';
import { NarratorBar } from './NarratorBar';
import { PlayerAvatarBadge } from './PlayerAvatarBadge';

interface NightScreenProps {
  state: GameState;
  narration: NarrationPlaybackState;
  onStartNight: () => void;
  onSubmitNightStep: (submission: NightStepSubmission) => void;
  onRepeatNarration: () => void;
  onToggleMute: () => void;
  onCycleRate: () => void;
}

function isWolfPlayer(p: PlayerState): boolean {
  return isPackWolfRole(p.currentRole) || p.wolfInfected;
}

interface NightStepContentProps {
  state: GameState;
  currentStep: NightStepState;
  alivePlayers: PlayerState[];
  onSubmitNightStep: (submission: NightStepSubmission) => void;
}

function NightStepContent({
  state,
  currentStep,
  alivePlayers,
  onSubmitNightStep,
}: NightStepContentProps) {
  const [selectedTargets, setSelectedTargets] = useState<string[]>([]);
  const [stepUnlocked, setStepUnlocked] = useState(state.config.mode === 'moderador');
  const [seerCheckedId, setSeerCheckedId] = useState<string | null>(null);
  const [witchHeal, setWitchHeal] = useState(false);
  const [witchPoisonId, setWitchPoisonId] = useState<string | null>(null);
  const [caughtSpyEnabled, setCaughtSpyEnabled] = useState(false);
  const [caughtSpyId, setCaughtSpyId] = useState<string | null>(null);

  const isGuidedPrivacyLocked = state.config.mode === 'mesa_guiada' && !stepUnlocked;

  function toggleTarget(playerId: string, maxSelect: number) {
    setSelectedTargets((prev) => {
      if (prev.includes(playerId)) {
        return prev.filter((id) => id !== playerId);
      }
      if (maxSelect === 1) {
        return [playerId];
      }
      if (prev.length >= maxSelect) {
        return [...prev.slice(1), playerId];
      }
      return [...prev, playerId];
    });
  }

  const activeWolves = alivePlayers.filter(isWolfPlayer);
  const livingGirl = alivePlayers.find((p) => p.currentRole === 'menininha');
  const attackedPlayer = currentStep.witchAttackedTargetId
    ? state.players.find((p) => p.id === currentStep.witchAttackedTargetId)
    : undefined;

  if (isGuidedPrivacyLocked) {
    return (
      <div className="my-6 flex flex-1 flex-col items-center justify-center">
        <div className="w-full rounded-3xl border border-slate-800 bg-[#0D121F] p-6 text-center space-y-4">
          <Moon className="mx-auto h-10 w-10 text-amber-300" />
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-indigo-300">
              Chamando agora
            </p>
            <h2 className="mt-1 text-2xl font-black text-white">{currentStep.title}</h2>
            <p className="mt-2 text-xs text-slate-400">
              Apenas quem tem este papel deve abrir os olhos e tocar na tela.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setStepUnlocked(true)}
            data-testid="unlock-night-step-btn"
            className="flex w-full min-h-14 items-center justify-center gap-2 rounded-2xl bg-amber-400 px-4 text-sm font-extrabold text-slate-950"
          >
            <Eye className="h-4 w-4" />
            Estou acordado(a) — Abrir ação
          </button>
        </div>
      </div>
    );
  }

  return (
    <>
      <div className="my-4 flex-1 space-y-4">
        <div className="rounded-2xl border border-slate-800 bg-[#0D121F] p-4">
          <h2 className="text-xl font-black text-white" data-testid="night-step-title">
            {currentStep.title}
          </h2>
          <p className="mt-1 text-xs text-slate-300 leading-relaxed">{currentStep.subtitle}</p>
        </div>

        {(currentStep.step === 'amantes_reconhecimento' || currentStep.step === 'macons') && (
          <div className="rounded-2xl border border-slate-800 bg-[#0D121F] p-4 space-y-3">
            <p className="text-xs font-semibold text-amber-300">
              {currentStep.step === 'amantes_reconhecimento'
                ? 'Estes são os dois Amantes ligados na partida:'
                : currentStep.activePlayerIds.length >= 2
                  ? 'Maçons inocentes na vila:'
                  : 'Você é o único Maçom em jogo.'}
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              {currentStep.activePlayerIds.map((id) => {
                const p = state.players.find((pl) => pl.id === id);
                if (!p) return null;
                return (
                  <div
                    key={p.id}
                    className="flex items-center gap-2.5 rounded-xl border border-slate-700 bg-[#080B13] p-2.5"
                  >
                    <PlayerAvatarBadge avatar={p.avatar} name={p.name} size="sm" />
                    <span className="text-xs font-bold text-white truncate">{p.name}</span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {currentStep.step === 'lacaio' && (
          <div className="rounded-2xl border border-rose-500/30 bg-rose-950/20 p-4 space-y-3">
            <p className="text-xs font-semibold text-rose-200">
              Estes são os Lobisomens que você ajuda em segredo:
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              {activeWolves.map((wolf) => (
                <div
                  key={wolf.id}
                  className="flex items-center gap-2.5 rounded-xl border border-rose-500/40 bg-[#080B13] p-2.5"
                >
                  <PlayerAvatarBadge avatar={wolf.avatar} name={wolf.name} size="sm" />
                  <span className="text-xs font-bold text-white truncate">{wolf.name}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {currentStep.step === 'lobisomem_alfa' && (
          <div className="rounded-2xl border border-rose-500/40 bg-rose-950/20 p-4 space-y-3">
            <p className="text-xs text-slate-300">
              Alvo escolhido pela alcateia:{' '}
              <strong className="text-white">{attackedPlayer?.name ?? 'Ninguém'}</strong>
            </p>
            <div className="grid grid-cols-1 gap-2">
              <button
                type="button"
                onClick={() => onSubmitNightStep({ alphaInfect: false })}
                className="min-h-12 rounded-xl border border-slate-700 bg-[#080B13] px-4 text-sm font-bold text-white"
              >
                Manter eliminação normal
              </button>
              <button
                type="button"
                onClick={() => onSubmitNightStep({ alphaInfect: true })}
                className="min-h-12 rounded-xl bg-rose-600 px-4 text-sm font-extrabold text-white"
              >
                🩸 Usar Infecção Única (vira Lobisomem)
              </button>
            </div>
          </div>
        )}

        {currentStep.step === 'bruxa' && (
          <div className="space-y-3">
            {!state.witchHealUsed && (
              <div className="rounded-2xl border border-purple-500/40 bg-purple-950/25 p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-purple-200">Poção de Cura (1 uso)</span>
                  <span className="text-xs text-slate-300">
                    Vítima: <strong>{attackedPlayer?.name ?? 'Nenhuma'}</strong>
                  </span>
                </div>
                {attackedPlayer && (
                  <button
                    type="button"
                    onClick={() => setWitchHeal((v) => !v)}
                    className={`w-full min-h-11 rounded-xl border text-xs font-bold transition ${
                      witchHeal
                        ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                        : 'border-slate-700 bg-[#080B13] text-slate-200'
                    }`}
                  >
                    {witchHeal ? '✓ Salvando esta vítima hoje' : `Salvar ${attackedPlayer.name}`}
                  </button>
                )}
              </div>
            )}

            {!state.witchPoisonUsed && (
              <div className="rounded-2xl border border-slate-800 bg-[#0D121F] p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-purple-200">
                    Poção de Veneno opcional (1 uso)
                  </span>
                  {witchPoisonId && (
                    <button
                      type="button"
                      onClick={() => setWitchPoisonId(null)}
                      className="text-[11px] text-slate-400 underline"
                    >
                      Limpar veneno
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {alivePlayers.map((p) => {
                    const picked = witchPoisonId === p.id;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => setWitchPoisonId(picked ? null : p.id)}
                        className={`flex items-center gap-2 rounded-xl border p-2 text-left transition ${
                          picked
                            ? 'border-purple-400 bg-purple-500/20'
                            : 'border-slate-800 bg-[#080B13]'
                        }`}
                      >
                        <PlayerAvatarBadge avatar={p.avatar} name={p.name} size="xs" selected={picked} />
                        <span className="text-xs font-semibold text-white truncate">{p.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {(currentStep.step === 'cupido' ||
          currentStep.step === 'guardiao' ||
          currentStep.step === 'lobisomens' ||
          currentStep.step === 'vidente' ||
          currentStep.step === 'lider_culto') && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2.5">
              {alivePlayers.map((p) => {
                const isGuardianBlocked =
                  currentStep.step === 'guardiao' && state.lastGuardianTargetId === p.id;
                const isCultMember = currentStep.step === 'lider_culto' && p.inCult;
                const isWolfAlly = currentStep.step === 'lobisomens' && isWolfPlayer(p);
                const disabled = isGuardianBlocked || isCultMember;
                const isSelected = selectedTargets.includes(p.id);

                return (
                  <button
                    key={p.id}
                    type="button"
                    disabled={disabled}
                    onClick={() => toggleTarget(p.id, currentStep.requiresTargetCount)}
                    data-testid={`night-target-${p.id}`}
                    className={`flex items-center gap-2.5 rounded-2xl border p-3 text-left transition ${
                      isSelected
                        ? 'border-amber-400 bg-amber-400/15'
                        : disabled
                          ? 'border-slate-800/50 bg-[#080B13]/40 opacity-45'
                          : 'border-slate-800 bg-[#0D121F] hover:border-slate-600'
                    }`}
                  >
                    <PlayerAvatarBadge
                      avatar={p.avatar}
                      name={p.name}
                      size="sm"
                      selected={isSelected}
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-white truncate">{p.name}</p>
                      {isGuardianBlocked && (
                        <p className="text-[10px] text-amber-300 flex items-center gap-1">
                          <Shield className="h-3 w-3" /> Ontem
                        </p>
                      )}
                      {isCultMember && (
                        <p className="text-[10px] text-teal-300">Já no culto</p>
                      )}
                      {isWolfAlly && (
                        <p className="text-[10px] text-rose-300">🐺 Alcateia</p>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>

            {currentStep.step === 'lobisomens' && livingGirl && (
              <div className="rounded-xl border border-slate-800 bg-[#0D121F] p-3 space-y-2">
                <label className="flex items-center justify-between text-xs text-slate-300">
                  <span>Menininha foi flagrada espiando?</span>
                  <input
                    type="checkbox"
                    checked={caughtSpyEnabled}
                    onChange={(e) => {
                      setCaughtSpyEnabled(e.target.checked);
                      setCaughtSpyId(e.target.checked ? livingGirl.id : null);
                    }}
                    className="h-4 w-4 accent-rose-500"
                  />
                </label>
              </div>
            )}

            {currentStep.step === 'vidente' && seerCheckedId && (
              <div className="rounded-2xl border border-sky-400/50 bg-sky-950/40 p-4 text-center">
                {(() => {
                  const target = state.players.find((pl) => pl.id === seerCheckedId);
                  const isWolf = target ? isWolfPlayer(target) : false;
                  return (
                    <>
                      <Sparkles className="mx-auto h-6 w-6 text-sky-300" />
                      <p className="mt-1 text-xs text-sky-200">
                        Visão sobre <strong>{target?.name}</strong>:
                      </p>
                      <p className="mt-1 text-lg font-black text-white">
                        {isWolf ? '🐺 É Lobisomem (Alcateia)!' : '🏡 Inocente à visão'}
                      </p>
                    </>
                  );
                })()}
              </div>
            )}
          </div>
        )}
      </div>

      {currentStep.step !== 'lobisomem_alfa' && (
        <div className="pt-2">
          {currentStep.step === 'vidente' && !seerCheckedId ? (
            <button
              type="button"
              disabled={selectedTargets.length !== 1}
              onClick={() => setSeerCheckedId(selectedTargets[0] ?? null)}
              data-testid="seer-reveal-btn"
              className="flex w-full min-h-14 items-center justify-center gap-2 rounded-2xl bg-sky-400 px-4 text-sm font-extrabold text-slate-950 disabled:opacity-40"
            >
              <Sparkles className="h-4 w-4" />
              Revelar Visão da Vidente
            </button>
          ) : (
            <button
              type="button"
              disabled={
                currentStep.requiresTargetCount > 0 &&
                selectedTargets.length !== currentStep.requiresTargetCount
              }
              onClick={() => {
                if (currentStep.step === 'bruxa') {
                  onSubmitNightStep({
                    witchHeal,
                    witchPoisonTargetId: witchPoisonId,
                  });
                } else {
                  onSubmitNightStep({
                    targetIds: selectedTargets,
                    caughtSpyId: caughtSpyEnabled ? caughtSpyId : null,
                  });
                }
              }}
              data-testid="confirm-night-step-btn"
              className="flex w-full min-h-14 items-center justify-center gap-2 rounded-2xl bg-amber-400 px-4 py-3.5 text-sm font-extrabold text-slate-950 disabled:opacity-40"
            >
              <Check className="h-4 w-4" />
              Confirmar e fechar os olhos
            </button>
          )}
        </div>
      )}
    </>
  );
}

export function NightScreen({
  state,
  narration,
  onStartNight,
  onSubmitNightStep,
  onRepeatNarration,
  onToggleMute,
  onCycleRate,
}: NightScreenProps) {
  const alivePlayers = getAlivePlayers(state);

  if (state.phase === 'night_intro') {
    return (
      <div className="flex min-h-dvh flex-col justify-between gap-4 bg-[#05070D] px-4 pt-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        <NarratorBar
          narration={narration}
          onRepeat={onRepeatNarration}
          onToggleMute={onToggleMute}
          onCycleRate={onCycleRate}
        />

        <div className="my-6 flex flex-1 flex-col items-center justify-center text-center">
          <div className="flex h-24 w-24 items-center justify-center rounded-full border border-indigo-400/30 bg-indigo-950/40 shadow-[0_0_50px_rgba(99,102,241,0.2)]">
            <Moon className="h-12 w-12 text-amber-300" />
          </div>
          <p className="mt-5 text-xs font-bold uppercase tracking-widest text-indigo-300">
            Rodada {state.round}
          </p>
          <h1 className="mt-1 text-3xl font-black text-white">A Vila Dorme</h1>
          <p className="mt-3 max-w-xs text-sm text-slate-400 leading-relaxed">
            Peça para todos fecharem os olhos e colocarem as mãos sobre os joelhos ou mesa antes de iniciar as chamadas.
          </p>
        </div>

        <button
          type="button"
          onClick={onStartNight}
          data-testid="begin-night-steps-btn"
          className="w-full min-h-14 rounded-2xl bg-amber-400 px-5 text-base font-extrabold text-slate-950 shadow-lg hover:bg-amber-300"
        >
          Iniciar Noite {state.round}
        </button>
      </div>
    );
  }

  const currentStep = state.currentNightStep;
  if (!currentStep) return null;

  return (
    <div className="flex min-h-dvh flex-col justify-between gap-4 bg-[#05070D] px-4 pt-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
      <div className="space-y-3">
        <NarratorBar
          narration={narration}
          onRepeat={onRepeatNarration}
          onToggleMute={onToggleMute}
          onCycleRate={onCycleRate}
        />

        <div className="flex items-center justify-between px-1 text-xs text-slate-400 tabular-nums">
          <span>Noite {state.round}</span>
          <span>
            Passo {state.nightStepIndex + 1} de {state.nightQueue.length}
          </span>
        </div>
      </div>

      <NightStepContent
        key={`${state.round}-${state.nightStepIndex}-${currentStep.step}`}
        state={state}
        currentStep={currentStep}
        alivePlayers={alivePlayers}
        onSubmitNightStep={onSubmitNightStep}
      />
    </div>
  );
}
