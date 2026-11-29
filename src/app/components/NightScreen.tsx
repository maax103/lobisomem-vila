import { useState } from 'react';
import { ArrowUpDown, BookOpen, Check, Eye, Heart, Moon, Shield, Smartphone, Sparkles } from 'lucide-react';
import type {
  GameState,
  NightStepState,
  NightStepSubmission,
  PassNightTurnState,
  PassNightTurnSubmission,
  PlayerState,
} from '../../domain/api';
import { getAlivePlayers, rollGirlSpyClue } from '../../domain/impl/engine';
import { getRoleDefinition, isPackWolfRole } from '../../domain/impl/roles';
import type { NarrationPlaybackState } from '../../narration/api';
import { AnimatedRoleArt } from './AnimatedRoleArt';
import { BottomActionBar } from './BottomActionBar';
import { NarratorBar } from './NarratorBar';
import { PlayerAvatarBadge } from './PlayerAvatarBadge';

interface NightScreenProps {
  state: GameState;
  narration: NarrationPlaybackState;
  onStartNight: () => void;
  onSubmitNightStep: (submission: NightStepSubmission) => void;
  onSubmitPassNightTurn: (submission: PassNightTurnSubmission) => void;
  onCancelMatch?: () => void;
  onOpenReorderPlayers?: () => void;
  onOpenMatchCatalog?: () => void;
  onRepeatNarration: () => void;
  onToggleMute: () => void;
  onCycleRate: () => void;
}

const FACTION_CARD_STYLE = {
  alcateia: 'border-rose-500/50 bg-rose-950/30 text-rose-200',
  vila: 'border-emerald-500/50 bg-emerald-950/30 text-emerald-200',
  neutro: 'border-amber-500/50 bg-amber-950/30 text-amber-200',
} as const;

function isWolfPlayer(p: PlayerState): boolean {
  return isPackWolfRole(p.currentRole) || p.wolfInfected;
}

function toggleTargetSelection(prev: string[], playerId: string, maxSelect: number): string[] {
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
}

function SeerVisionCard({
  target,
  mode,
}: {
  target: PlayerState | undefined;
  mode: 'exact' | 'aura';
}) {
  if (!target) return null;
  if (mode === 'exact') {
    const targetRole = getRoleDefinition(target.currentRole);
    const factionLabel =
      targetRole.faction === 'alcateia'
        ? 'Alcateia'
        : targetRole.faction === 'vila'
          ? 'Aldeia'
          : 'Papel Neutro';
    return (
      <div
        className="rounded-2xl border border-sky-400/50 bg-sky-950/40 p-4 text-center space-y-1.5"
        data-testid="seer-vision-card"
      >
        <Sparkles className="mx-auto h-6 w-6 text-sky-300" />
        <p className="text-xs text-sky-200">
          Visão exata sobre <strong>{target.name}</strong>:
        </p>
        <p className="text-lg font-black text-white" data-testid="seer-vision-role">
          {targetRole.emoji} {targetRole.name}
        </p>
        <p className="text-[11px] font-bold uppercase tracking-wider text-sky-300">
          {factionLabel}
        </p>
        <p className="text-xs text-slate-200 leading-relaxed">{targetRole.shortSummary}</p>
      </div>
    );
  }

  const isWolf = isWolfPlayer(target);
  return (
    <div
      className="rounded-2xl border border-cyan-400/50 bg-cyan-950/40 p-4 text-center space-y-1"
      data-testid="seer-vision-card"
    >
      <Sparkles className="mx-auto h-6 w-6 text-cyan-300" />
      <p className="text-xs text-cyan-200">
        Aura de <strong>{target.name}</strong>:
      </p>
      <p className="text-lg font-black text-white" data-testid="seer-vision-role">
        {isWolf ? '🐺 É Lobisomem (Alcateia)!' : '🏡 Inocente à visão'}
      </p>
    </div>
  );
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
    setSelectedTargets((prev) => toggleTargetSelection(prev, playerId, maxSelect));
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
          currentStep.step === 'vidente_aura' ||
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

            {(currentStep.step === 'vidente' || currentStep.step === 'vidente_aura') &&
              seerCheckedId && (
                <SeerVisionCard
                  target={state.players.find((pl) => pl.id === seerCheckedId)}
                  mode={currentStep.step === 'vidente' ? 'exact' : 'aura'}
                />
              )}
          </div>
        )}
      </div>

      {currentStep.step !== 'lobisomem_alfa' && (
        <BottomActionBar>
          {(currentStep.step === 'vidente' || currentStep.step === 'vidente_aura') &&
          !seerCheckedId ? (
            <button
              type="button"
              disabled={selectedTargets.length !== 1}
              onClick={() => setSeerCheckedId(selectedTargets[0] ?? null)}
              data-testid="seer-reveal-btn"
              className="flex w-full min-h-14 items-center justify-center gap-2 rounded-2xl bg-sky-400 px-4 text-sm font-extrabold text-slate-950 disabled:opacity-40"
            >
              <Sparkles className="h-4 w-4" />
              {currentStep.step === 'vidente' ? 'Revelar Papel Exato' : 'Revelar Aura'}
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
        </BottomActionBar>
      )}
    </>
  );
}

interface PassNightTurnContentProps {
  state: GameState;
  turn: PassNightTurnState;
  alivePlayers: PlayerState[];
  onSubmitPassNightTurn: (submission: PassNightTurnSubmission) => void;
}

function PassNightTurnContent({
  state,
  turn,
  alivePlayers,
  onSubmitPassNightTurn,
}: PassNightTurnContentProps) {
  const [turnUnlocked, setTurnUnlocked] = useState(false);
  const [selectedTargets, setSelectedTargets] = useState<string[]>([]);
  const [alphaInfect, setAlphaInfect] = useState(false);
  const [witchHeal, setWitchHeal] = useState(false);
  const [witchPoisonId, setWitchPoisonId] = useState<string | null>(null);
  const [seerCheckedId, setSeerCheckedId] = useState<string | null>(null);
  const [spyResult, setSpyResult] = useState<{ suspectIds: string[]; caught: boolean } | null>(null);
  const [decoyTargetId, setDecoyTargetId] = useState<string | null>(null);
  const [showRoleCard, setShowRoleCard] = useState(false);

  const player = state.players.find((p) => p.id === turn.playerId);
  const role = getRoleDefinition(turn.roleId);
  const isFirstNight = state.round === 1;
  const isLastTurn = state.passTurnIndex + 1 >= state.passTurnQueue.length;

  if (!player) return null;

  if (!turnUnlocked) {
    return (
      <div className="my-6 flex flex-1 flex-col items-center justify-center">
        <div className="w-full rounded-3xl border border-slate-800 bg-[#0D121F] p-6 text-center space-y-4">
          <div className="flex flex-col items-center">
            <PlayerAvatarBadge avatar={player.avatar} name={player.name} size="xl" />
            <p className="mt-3 text-xs font-bold uppercase tracking-widest text-amber-300">
              Passe o celular para
            </p>
            <h2
              className="mt-1 text-2xl font-black text-white"
              data-testid="pass-turn-player-name"
            >
              {player.name}
            </h2>
          </div>

          <p className="text-xs text-slate-400 leading-relaxed">
            {isFirstNight
              ? `Todos ficam de olhos abertos — apenas ${player.name} olha a tela para descobrir sua carta secreta e fazer sua primeira ação.`
              : `Todos podem continuar de olhos abertos na roda; apenas ${player.name} deve olhar para a tela agora.`}
          </p>

          <button
            type="button"
            onClick={() => setTurnUnlocked(true)}
            data-testid="unlock-pass-turn-btn"
            className="flex w-full min-h-14 items-center justify-center gap-2 rounded-2xl bg-amber-400 px-4 text-sm font-extrabold text-slate-950 hover:bg-amber-300"
          >
            <Eye className="h-4 w-4 shrink-0" />
            {isFirstNight
              ? `Sou ${player.name} — Revelar carta e agir`
              : `Sou ${player.name} — Ver meu comando`}
          </button>
        </div>
      </div>
    );
  }

  const attackedPlayer = turn.knownWolfAttackTargetId
    ? state.players.find((p) => p.id === turn.knownWolfAttackTargetId)
    : undefined;
  const loverPartner = turn.loverPartnerId
    ? state.players.find((p) => p.id === turn.loverPartnerId)
    : undefined;
  const allyPlayers = (turn.knownAllyIds ?? [])
    .map((id) => state.players.find((p) => p.id === id))
    .filter((p): p is PlayerState => Boolean(p));

  const showsTargetGrid =
    turn.actionKind === 'lobisomem' ||
    turn.actionKind === 'cupido' ||
    turn.actionKind === 'guardiao' ||
    turn.actionKind === 'vidente' ||
    turn.actionKind === 'vidente_aura' ||
    (turn.actionKind === 'lider_culto' && turn.requiresTargetCount > 0);

  const isPassiveStyle =
    turn.actionKind === 'passivo' ||
    turn.actionKind === 'macom' ||
    turn.actionKind === 'lacaio';

  const confirmDisabled =
    turn.requiresTargetCount > 0 && selectedTargets.length !== turn.requiresTargetCount;

  function handleConfirm() {
    if (confirmDisabled) return;

    if (turn.actionKind === 'bruxa') {
      onSubmitPassNightTurn({
        witchHeal,
        witchPoisonTargetId: witchPoisonId,
      });
      return;
    }

    if (turn.actionKind === 'menininha') {
      onSubmitPassNightTurn({
        girlSpied: Boolean(spyResult),
        girlCaught: spyResult?.caught ?? false,
      });
      return;
    }

    if (isPassiveStyle) {
      onSubmitPassNightTurn({ decoyTargetId });
      return;
    }

    onSubmitPassNightTurn({
      targetIds: selectedTargets,
      alphaInfect: turn.actionKind === 'lobisomem' ? alphaInfect : undefined,
    });
  }

  return (
    <>
      <div className="my-4 flex-1 space-y-4">
        {/* Carta completa na 1ª noite (ou resumo + expandir nas seguintes) */}
        {isFirstNight ? (
          <div
            className={`rounded-2xl border p-4 space-y-3 ${FACTION_CARD_STYLE[role.faction]}`}
            data-testid="first-night-role-card"
          >
            <AnimatedRoleArt roleId={role.id} size="lg" />

            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-widest opacity-80">
                  {role.faction === 'alcateia'
                    ? 'Sua função • Alcateia'
                    : role.faction === 'vila'
                      ? 'Sua função • Aldeia'
                      : 'Sua função • Papel Neutro'}
                </p>
                <h2
                  className="text-lg font-black text-white leading-tight"
                  data-testid="pass-turn-role-title"
                >
                  {role.emoji} {role.name}
                </h2>
              </div>
              <span
                className="rounded-lg bg-black/35 px-2.5 py-1 text-[11px] font-semibold text-slate-200 shrink-0"
                data-testid="pass-turn-action-kind"
                data-action={turn.actionKind}
              >
                1ª Ação
              </span>
            </div>
            <p className="text-xs leading-relaxed opacity-95">{role.shortSummary}</p>
            <p className="rounded-xl bg-black/30 px-3 py-2 text-[11px] leading-relaxed">
              <strong>Comando agora:</strong> {turn.subtitle}
            </p>
          </div>
        ) : (
          <div className="rounded-2xl border border-slate-800 bg-[#0D121F] p-4 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span
                className="inline-flex items-center gap-1.5 rounded-full bg-amber-400/15 px-3 py-1 text-xs font-bold text-amber-200"
                data-testid="pass-turn-role-title"
              >
                {role.emoji} {role.name}
              </span>
              <span
                className="text-[11px] font-semibold text-slate-400"
                data-testid="pass-turn-action-kind"
                data-action={turn.actionKind}
              >
                {turn.title}
              </span>
            </div>
            <p className="text-xs text-slate-200 leading-relaxed">{turn.subtitle}</p>
            <button
              type="button"
              onClick={() => setShowRoleCard((v) => !v)}
              className="text-[11px] font-semibold text-amber-300 underline"
            >
              {showRoleCard ? 'Ocultar descrição da carta' : 'Ver descrição da carta'}
            </button>
            {showRoleCard && (
              <div className="rounded-xl bg-[#080B13] p-3 text-xs text-slate-300 leading-relaxed space-y-1">
                <p>{role.shortSummary}</p>
                <p className="text-[11px] text-slate-400">
                  <strong>À noite:</strong> {role.nightInstruction}
                </p>
              </div>
            )}
          </div>
        )}

        {/* Avisos privados (conversão, promoção da aprendiz, escudo do ancião) */}
        {turn.privateNotices && turn.privateNotices.length > 0 && (
          <div className="space-y-2">
            {turn.privateNotices.map((notice) => (
              <div
                key={notice}
                className="rounded-2xl border border-amber-400/50 bg-amber-950/35 px-4 py-3 text-xs font-semibold text-amber-100 leading-relaxed"
              >
                {notice}
              </div>
            ))}
          </div>
        )}

        {/* Par de Amante */}
        {loverPartner && (
          <div className="flex items-center gap-2.5 rounded-2xl border border-pink-400/40 bg-pink-950/25 px-4 py-3 text-xs text-pink-100">
            <Heart className="h-4 w-4 shrink-0 text-pink-300" />
            <span>
              Seu par como Amante nesta partida é <strong>{loverPartner.name}</strong>. Se um cair, o outro cai junto.
            </span>
          </div>
        )}

        {/* Aliados conhecidos (Lobos, Maçons, Lacaio) */}
        {allyPlayers.length > 0 && (
          <div className="rounded-2xl border border-slate-800 bg-[#0D121F] p-4 space-y-2.5">
            <p className="text-xs font-bold text-amber-300">
              {turn.roleId === 'macom'
                ? allyPlayers.length >= 2
                  ? 'Maçons inocentes na roda:'
                  : 'Você é o único Maçom vivo.'
                : turn.roleId === 'lacaio'
                  ? 'Lobisomens que você ajuda em segredo:'
                  : 'Integrantes da Alcateia:'}
            </p>
            <div className="grid grid-cols-2 gap-2">
              {allyPlayers.map((ally) => (
                <div
                  key={ally.id}
                  className="flex items-center gap-2 rounded-xl border border-slate-700 bg-[#080B13] p-2"
                >
                  <PlayerAvatarBadge avatar={ally.avatar} name={ally.name} size="xs" />
                  <span className="text-xs font-bold text-white truncate">{ally.name}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Votos parciais da alcateia */}
        {turn.actionKind === 'lobisomem' && turn.packVotesSoFar && turn.packVotesSoFar.length > 0 && (
          <div className="rounded-2xl border border-rose-500/40 bg-rose-950/25 p-3.5 space-y-1.5">
            <p className="text-xs font-bold text-rose-200">Votos já registrados na Alcateia:</p>
            {turn.packVotesSoFar.map((vote) => (
              <p key={vote.wolfId} className="text-xs text-rose-100">
                • <strong>{vote.wolfName}</strong> apontou para <strong>{vote.targetName}</strong>
              </p>
            ))}
          </div>
        )}

        {/* Alvo obrigatório (Lobo, Guardião, Vidente, Cupido, Culto) */}
        {showsTargetGrid && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2.5">
              {alivePlayers.map((p) => {
                const isGuardianBlocked =
                  turn.actionKind === 'guardiao' && state.lastGuardianTargetId === p.id;
                const isCultMember = turn.actionKind === 'lider_culto' && p.inCult;
                const isWolfAlly = turn.actionKind === 'lobisomem' && isWolfPlayer(p);
                const disabled =
                  isGuardianBlocked ||
                  isCultMember ||
                  ((turn.actionKind === 'vidente' || turn.actionKind === 'vidente_aura') &&
                    Boolean(seerCheckedId));
                const isSelected = selectedTargets.includes(p.id);

                return (
                  <button
                    key={p.id}
                    type="button"
                    disabled={disabled}
                    onClick={() =>
                      setSelectedTargets((prev) =>
                        toggleTargetSelection(prev, p.id, turn.requiresTargetCount),
                      )
                    }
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
                      {isCultMember && <p className="text-[10px] text-teal-300">Já no culto</p>}
                      {isWolfAlly && <p className="text-[10px] text-rose-300">🐺 Alcateia</p>}
                    </div>
                  </button>
                );
              })}
            </div>

            {turn.actionKind === 'lobisomem' && turn.canAlphaInfect && (
              <label className="flex items-center justify-between gap-3 rounded-2xl border border-rose-500/40 bg-rose-950/25 px-4 py-3 text-xs text-rose-100">
                <span>🩸 Usar Infecção Única do Alfa (transforma vítima em Lobisomem)</span>
                <input
                  type="checkbox"
                  checked={alphaInfect}
                  onChange={(e) => setAlphaInfect(e.target.checked)}
                  data-testid="alpha-infect-toggle"
                  className="h-4 w-4 shrink-0 accent-rose-500"
                />
              </label>
            )}

            {(turn.actionKind === 'vidente' || turn.actionKind === 'vidente_aura') &&
              seerCheckedId && (
                <SeerVisionCard
                  target={state.players.find((pl) => pl.id === seerCheckedId)}
                  mode={turn.actionKind === 'vidente' ? 'exact' : 'aura'}
                />
              )}
          </div>
        )}

        {/* Ação da Bruxa */}
        {turn.actionKind === 'bruxa' && (
          <div className="space-y-3">
            {!state.witchHealUsed && (
              <div className="rounded-2xl border border-purple-500/40 bg-purple-950/25 p-4 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-purple-200">Poção de Cura (1 uso)</span>
                  <span className="text-xs text-slate-300">
                    {turn.wolvesStillPending
                      ? 'Lobos ainda vão jogar nesta noite'
                      : `Vítima: ${attackedPlayer?.name ?? 'Nenhuma'}`}
                  </span>
                </div>
                {(turn.wolvesStillPending || attackedPlayer) && (
                  <button
                    type="button"
                    onClick={() => setWitchHeal((v) => !v)}
                    data-testid="witch-heal-btn"
                    className={`w-full min-h-11 rounded-xl border px-3 text-xs font-bold transition ${
                      witchHeal
                        ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                        : 'border-slate-700 bg-[#080B13] text-slate-200'
                    }`}
                  >
                    {witchHeal
                      ? '✓ Cura ativada para esta noite'
                      : turn.wolvesStillPending
                        ? 'Ativar Cura preventiva (protege a vítima da alcateia hoje)'
                        : `Salvar ${attackedPlayer?.name}`}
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
                        data-testid={`witch-poison-${p.id}`}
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

        {/* Ação da Menininha */}
        {turn.actionKind === 'menininha' && (
          <div className="rounded-2xl border border-pink-500/35 bg-[#0D121F] p-4 space-y-3">
            {!spyResult ? (
              <>
                <p className="text-xs text-slate-300 leading-relaxed">
                  Ao espiar nas sombras, você vê 2 nomes suspeitos (1 lobo real e 1 inocente), mas corre risco de ser flagrada e eliminada ao amanhecer.
                </p>
                <button
                  type="button"
                  onClick={() => setSpyResult(rollGirlSpyClue(state, turn.playerId))}
                  data-testid="girl-spy-btn"
                  className="w-full min-h-12 rounded-xl border border-pink-400/50 bg-pink-500/15 px-4 text-xs font-extrabold text-pink-200 hover:bg-pink-500/25"
                >
                  👀 Espiar nas sombras (arriscado)
                </button>
              </>
            ) : (
              <div className="space-y-2.5" data-testid="girl-spy-result">
                <p className="text-xs font-bold text-pink-200">
                  {spyResult.caught
                    ? '😱 Você foi flagrada espiando a alcateia!'
                    : '🤫 Você espiou sem ser notada!'}
                </p>
                <p className="text-xs text-slate-200 leading-relaxed">
                  Entre{' '}
                  <strong>
                    {spyResult.suspectIds
                      .map((id) => state.players.find((pl) => pl.id === id)?.name)
                      .filter(Boolean)
                      .join(' e ')}
                  </strong>
                  , um rastro suspeito aponta para a alcateia.
                </p>
              </div>
            )}
          </div>
        )}

        {/* Disfarce opcional para papéis sem ação noturna obrigatória */}
        {isPassiveStyle && (
          <div className="rounded-2xl border border-slate-800 bg-[#0D121F] p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-200">
                Palpite secreto (disfarce opcional)
              </span>
              {decoyTargetId && (
                <button
                  type="button"
                  onClick={() => setDecoyTargetId(null)}
                  className="text-[11px] text-slate-400 underline"
                >
                  Limpar
                </button>
              )}
            </div>
            <p className="text-[11px] text-slate-400 leading-relaxed">
              Não altera o resultado da noite — serve apenas para você tocar na tela como quem tem poder.
            </p>
            <div className="grid grid-cols-2 gap-2">
              {alivePlayers.map((p) => {
                const picked = decoyTargetId === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setDecoyTargetId(picked ? null : p.id)}
                    data-testid={`decoy-target-${p.id}`}
                    className={`flex items-center gap-2 rounded-xl border p-2 text-left transition ${
                      picked
                        ? 'border-amber-400/70 bg-amber-400/10'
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

      <BottomActionBar>
        {(turn.actionKind === 'vidente' || turn.actionKind === 'vidente_aura') && !seerCheckedId ? (
          <button
            type="button"
            disabled={selectedTargets.length !== 1}
            onClick={() => setSeerCheckedId(selectedTargets[0] ?? null)}
            data-testid="seer-reveal-btn"
            className="flex w-full min-h-14 items-center justify-center gap-2 rounded-2xl bg-sky-400 px-4 text-sm font-extrabold text-slate-950 disabled:opacity-40"
          >
            <Sparkles className="h-4 w-4" />
            {turn.actionKind === 'vidente' ? 'Revelar Papel Exato' : 'Revelar Aura'}
          </button>
        ) : (
          <button
            type="button"
            disabled={confirmDisabled}
            onClick={handleConfirm}
            data-testid="confirm-pass-turn-btn"
            className="flex w-full min-h-14 items-center justify-center gap-2 rounded-2xl bg-amber-400 px-4 py-3.5 text-sm font-extrabold text-slate-950 disabled:opacity-40"
          >
            <Check className="h-4 w-4" />
            {isLastTurn ? 'Confirmar e revelar o amanhecer' : 'Confirmar e passar o celular'}
          </button>
        )}
      </BottomActionBar>
    </>
  );
}

export function NightScreen({
  state,
  narration,
  onStartNight,
  onSubmitNightStep,
  onSubmitPassNightTurn,
  onCancelMatch,
  onOpenReorderPlayers,
  onOpenMatchCatalog,
  onRepeatNarration,
  onToggleMute,
  onCycleRate,
}: NightScreenProps) {
  const alivePlayers = getAlivePlayers(state);
  const isPassPhoneMode = state.config.mode === 'passar_celular';
  const lynchedPlayer = state.lastLynchedPlayerId
    ? state.players.find((p) => p.id === state.lastLynchedPlayerId)
    : undefined;
  const lynchedRole = lynchedPlayer ? getRoleDefinition(lynchedPlayer.currentRole) : undefined;

  if (state.phase === 'night_intro') {
    return (
      <div className="flex min-h-dvh flex-col justify-between gap-4 bg-[#05070D] px-4 pt-4 pb-28">
        <div className="space-y-3">
          <NarratorBar
            narration={narration}
            onRepeat={onRepeatNarration}
            onToggleMute={onToggleMute}
            onCycleRate={onCycleRate}
          />
          {(onOpenMatchCatalog || (isPassPhoneMode && state.round === 1 && onCancelMatch)) && (
            <div className="flex items-center justify-between gap-2">
              {onOpenMatchCatalog ? (
                <button
                  type="button"
                  onClick={onOpenMatchCatalog}
                  data-testid="in-game-catalog-btn"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-[#0D121F] px-3 py-1.5 text-xs font-semibold text-amber-300 hover:border-amber-400/50"
                >
                  <BookOpen className="h-3.5 w-3.5 shrink-0" />
                  Papéis da Partida
                </button>
              ) : (
                <span />
              )}
              {isPassPhoneMode && state.round === 1 && onCancelMatch && (
                <button
                  type="button"
                  onClick={onCancelMatch}
                  data-testid="night-back-setup-btn"
                  className="rounded-xl border border-slate-700 bg-[#0D121F] px-3.5 py-1.5 text-xs font-semibold text-slate-300 hover:border-slate-500"
                >
                  Voltar
                </button>
              )}
            </div>
          )}
        </div>

        <div className="my-6 flex flex-1 flex-col items-center justify-center text-center">
          <div className="flex h-24 w-24 items-center justify-center rounded-full border border-indigo-400/30 bg-indigo-950/40 shadow-[0_0_50px_rgba(99,102,241,0.2)]">
            {isPassPhoneMode ? (
              <Smartphone className="h-11 w-11 text-amber-300" />
            ) : (
              <Moon className="h-12 w-12 text-amber-300" />
            )}
          </div>
          <p className="mt-5 text-xs font-bold uppercase tracking-widest text-indigo-300">
            Rodada {state.round}
          </p>
          <h1 className="mt-1 text-3xl font-black text-white">
            {isPassPhoneMode ? `Noite ${state.round} na Vila` : 'A Vila Dorme'}
          </h1>
          <p className="mt-3 max-w-xs text-sm text-slate-400 leading-relaxed">
            {isPassPhoneMode
              ? state.round === 1
                ? 'Olhos abertos! Passem 1 celular na ordem da roda: cada pessoa descobre sua carta secreta e já faz a primeira ação no mesmo turno.'
                : 'Olhos abertos! Passem 1 celular na ordem da roda. Cada jogador faz seu comando em segredo e, no amanhecer, o narrador de IA explica o que aconteceu.'
              : 'Peça para todos fecharem os olhos e colocarem as mãos sobre os joelhos ou mesa antes de iniciar as chamadas.'}
          </p>

          {state.round > 1 && lynchedPlayer && lynchedRole && (
            <div
              className="mt-4 rounded-2xl border border-slate-800 bg-[#0D121F] px-4 py-2.5 text-xs text-slate-200"
              data-testid="voted-summary-badge"
            >
              Eliminado na votação: <strong>{lynchedPlayer.name}</strong>
              {state.config.revealVotedRole
                ? ` (${lynchedRole.emoji} ${lynchedRole.name})`
                : ''}
            </div>
          )}

          {alivePlayers.length > 0 && (
            <div className="mt-5 flex max-w-sm flex-col items-center gap-3">
              <div
                data-testid="night-order-preview"
                className="flex flex-wrap justify-center gap-1.5"
              >
                {alivePlayers.map((p, idx) => (
                  <span
                    key={p.id}
                    className="rounded-full border border-slate-700 bg-[#0D121F] px-2.5 py-1 text-[11px] font-semibold text-slate-200 tabular-nums"
                  >
                    {idx + 1}. {p.name}
                  </span>
                ))}
              </div>

              {onOpenReorderPlayers && alivePlayers.length >= 2 && (
                <button
                  type="button"
                  onClick={onOpenReorderPlayers}
                  data-testid="open-reorder-players-btn"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/40 bg-amber-400/10 px-3.5 py-2 text-xs font-bold text-amber-300 hover:bg-amber-400/20"
                >
                  <ArrowUpDown className="h-3.5 w-3.5 shrink-0" />
                  Mudar ordem da roda
                </button>
              )}
            </div>
          )}
        </div>

        <BottomActionBar>
          <button
            type="button"
            onClick={onStartNight}
            data-testid="begin-night-steps-btn"
            className="w-full min-h-14 rounded-2xl bg-amber-400 px-5 text-base font-extrabold text-slate-950 shadow-lg hover:bg-amber-300"
          >
            {isPassPhoneMode
              ? state.round === 1
                ? 'Iniciar Revelação e Noite 1'
                : `Iniciar Turnos da Noite ${state.round}`
              : `Iniciar Noite ${state.round}`}
          </button>
        </BottomActionBar>
      </div>
    );
  }

  if (isPassPhoneMode) {
    const currentTurn = state.currentPassTurn;
    if (!currentTurn) return null;

    return (
      <div className="flex min-h-dvh flex-col justify-between gap-4 bg-[#05070D] px-4 pt-4 pb-28">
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
              Jogador {state.passTurnIndex + 1} de {state.passTurnQueue.length}
            </span>
          </div>
        </div>

        <PassNightTurnContent
          key={`${state.round}-${state.passTurnIndex}-${currentTurn.playerId}`}
          state={state}
          turn={currentTurn}
          alivePlayers={alivePlayers}
          onSubmitPassNightTurn={onSubmitPassNightTurn}
        />
      </div>
    );
  }

  const currentStep = state.currentNightStep;
  if (!currentStep) return null;

  return (
    <div className="flex min-h-dvh flex-col justify-between gap-4 bg-[#05070D] px-4 pt-4 pb-28">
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
