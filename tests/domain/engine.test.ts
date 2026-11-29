import { describe, expect, it } from 'vitest';
import type { GameMode, GameState, PlayerInput, RoleDeck, RoleId } from '../../src/domain/api';
import {
  createMatch,
  getAlivePlayers,
  markRoleRevealed,
  reorderMatchPlayers,
  revealAllRolesForModerator,
  rollGirlSpyClue,
  startDebate,
  startNight,
  startVoting,
  submitDayVote,
  submitHunterShot,
  submitNightStep,
  submitPassNightTurn,
} from '../../src/domain/impl/engine';

function makePlayers(count: number): PlayerInput[] {
  return Array.from({ length: count }, (_, idx) => ({
    id: `p${idx + 1}`,
    name: `Jogador ${idx + 1}`,
    avatar: { kind: 'emoji', emoji: '🐺', bgColor: '#1E293B' },
  }));
}

/** Cria partida com papéis posicionados exatamente na ordem fornecida. */
function createDeterministicState(roles: RoleId[], mode: GameMode = 'moderador'): GameState {
  const players = makePlayers(roles.length);
  const deck: RoleDeck = {};
  for (const r of roles) {
    deck[r] = (deck[r] ?? 0) + 1;
  }
  const base = createMatch({
    players,
    deck,
    config: { mode, presetId: 'personalizado', debateSeconds: 180 },
  });
  return {
    ...base,
    players: base.players.map((p, idx) => ({
      ...p,
      initialRole: roles[idx]!,
      currentRole: roles[idx]!,
      inCult: roles[idx] === 'lider_culto',
    })),
  };
}

describe('Motor de regras do Lobisomem (19 papéis)', () => {
  it('faz revelação sequencial de cartas até a Noite 1 e suporta 10 jogadores completos', () => {
    const players = makePlayers(10);
    let state = createMatch({
      players,
      deck: {
        lobisomem: 2,
        vidente: 1,
        guardiao: 1,
        bruxa: 1,
        cacador: 1,
        prefeito: 1,
        aldeao: 3,
      },
      config: { mode: 'mesa_guiada', presetId: 'classico_10', debateSeconds: 300 },
    });

    expect(state.phase).toBe('role_reveal');
    for (let i = 0; i < 10; i++) {
      expect(state.revealIndex).toBe(i);
      state = markRoleRevealed(state);
    }
    expect(state.phase).toBe('night_intro');
  });

  it('aplica proteção do Guardião, impede repetição em noites seguidas e permite Bruxa salvar ou envenenar', () => {
    let state = createDeterministicState([
      'lobisomem',
      'guardiao',
      'bruxa',
      'vidente',
      'aldeao',
      'aldeao',
    ]);
    state = revealAllRolesForModerator(state);
    state = startNight(state);

    // Noite 1: Guardião protege p5; Lobos atacam p5 (salvo!); Bruxa envenena p6; Vidente olha p1
    expect(state.currentNightStep?.step).toBe('guardiao');
    state = submitNightStep(state, { targetIds: ['p5'] });

    expect(state.currentNightStep?.step).toBe('lobisomens');
    state = submitNightStep(state, { targetIds: ['p5'] });

    expect(state.currentNightStep?.step).toBe('bruxa');
    expect(state.currentNightStep?.witchAttackedTargetId).toBe('p5');
    state = submitNightStep(state, { witchHeal: false, witchPoisonTargetId: 'p6' });

    expect(state.currentNightStep?.step).toBe('vidente');
    state = submitNightStep(state, { targetIds: ['p1'] });

    expect(state.phase).toBe('dawn_report');
    expect(state.dawnReport?.savedFromAttack).toBe(true);
    expect(state.dawnReport?.deadPlayerIds).toEqual(['p6']);

    // Dia 1: pula voto -> Noite 2 -> Guardião não pode repetir p5
    state = startDebate(state);
    state = startVoting(state);
    state = submitDayVote(state, null);
    expect(state.phase).toBe('night_intro');

    state = startNight(state);
    expect(state.currentNightStep?.step).toBe('guardiao');
    expect(() => submitNightStep(state, { targetIds: ['p5'] })).toThrow();

    // Guardião protege p4, Lobos atacam p5, Bruxa salva p5 com Poção de Cura única
    state = submitNightStep(state, { targetIds: ['p4'] });
    state = submitNightStep(state, { targetIds: ['p5'] });
    state = submitNightStep(state, { witchHeal: true });
    state = submitNightStep(state, { targetIds: ['p2'] });

    expect(state.phase).toBe('dawn_report');
    expect(state.dawnReport?.deadPlayerIds).toEqual([]);
    expect(state.witchHealUsed).toBe(true);
    expect(state.witchPoisonUsed).toBe(true);
  });

  it('dispara último tiro do Caçador, propaga morte para Amante e promove Vidente Aprendiz', () => {
    let state = createDeterministicState([
      'cupido',
      'lobisomem',
      'vidente',
      'vidente_aprendiz',
      'cacador',
      'aldeao',
    ]);
    state = revealAllRolesForModerator(state);
    state = startNight(state);

    // Noite 1: Cupido une p3 (Vidente) e p6 (Aldeão)
    expect(state.currentNightStep?.step).toBe('cupido');
    state = submitNightStep(state, { targetIds: ['p3', 'p6'] });
    expect(state.currentNightStep?.step).toBe('amantes_reconhecimento');
    state = submitNightStep(state, {});

    // Lobos atacam p5 (Caçador)
    state = submitNightStep(state, { targetIds: ['p5'] });
    // Vidente investiga p2
    state = submitNightStep(state, { targetIds: ['p2'] });

    // Caçador morreu à noite -> hunter_revenge antes do amanhecer
    expect(state.phase).toBe('hunter_revenge');
    // Caçador atira em p3 (Vidente, amante de p6) -> p6 morre por amor e p4 (Aprendiz) vira Vidente!
    state = submitHunterShot(state, 'p3');

    // Sobram p1 (Cupido), p2 (Lobisomem), p4 (Vidente promovida) -> 1 lobo vs 2 vila -> continua no dawn_report
    expect(state.phase).toBe('dawn_report');
    const p6 = state.players.find((p) => p.id === 'p6');
    const p4 = state.players.find((p) => p.id === 'p4');
    expect(p6?.alive).toBe(false);
    expect(p4?.currentRole).toBe('vidente');
  });

  it('dá vitória imediata ao Bobo da Corte se ele for eliminado na votação do dia', () => {
    let state = createDeterministicState(['lobisomem', 'bobo_da_corte', 'aldeao', 'aldeao', 'aldeao']);
    state = revealAllRolesForModerator(state);
    state = startNight(state);
    state = submitNightStep(state, { targetIds: ['p3'] });
    state = startDebate(state);
    state = startVoting(state);
    state = submitDayVote(state, 'p2');

    expect(state.phase).toBe('game_over');
    expect(state.winner?.winner).toBe('bobo_da_corte');
  });

  it('converte o Amaldiçoado em Lobisomem e faz Ancião resistir ao 1º ataque noturno', () => {
    let state = createDeterministicState([
      'lobisomem',
      'amaldicoado',
      'anciao',
      'aldeao',
      'aldeao',
    ]);
    state = revealAllRolesForModerator(state);

    // Noite 1: Lobisomem ataca o Ancião -> sobrevive ao 1º ataque
    state = startNight(state);
    state = submitNightStep(state, { targetIds: ['p3'] });
    expect(state.phase).toBe('dawn_report');
    expect(state.dawnReport?.elderSurvived).toBe(true);
    expect(state.players.find((p) => p.id === 'p3')?.alive).toBe(true);

    // Pula votação -> Noite 2: Lobisomem morde o Amaldiçoado -> vira Lobisomem
    state = startDebate(state);
    state = startVoting(state);
    state = submitDayVote(state, null);
    state = startNight(state);
    state = submitNightStep(state, { targetIds: ['p2'] });

    expect(state.phase).toBe('dawn_report');
    const cursed = state.players.find((p) => p.id === 'p2');
    expect(cursed?.alive).toBe(true);
    expect(cursed?.currentRole).toBe('lobisomem');
  });

  it('suporta infecção do Lobisomem Alfa, vitória do Líder de Culto e Lobisomem Solitário', () => {
    // 1. Infecção do Lobisomem Alfa
    let alphaState = createDeterministicState([
      'lobisomem_alfa',
      'aldeao',
      'aldeao',
      'aldeao',
      'aldeao',
    ]);
    alphaState = revealAllRolesForModerator(alphaState);
    alphaState = startNight(alphaState);
    alphaState = submitNightStep(alphaState, { targetIds: ['p2'] });
    expect(alphaState.currentNightStep?.step).toBe('lobisomem_alfa');
    alphaState = submitNightStep(alphaState, { alphaInfect: true });
    expect(alphaState.alphaInfectionUsed).toBe(true);
    expect(alphaState.players.find((p) => p.id === 'p2')?.currentRole).toBe('lobisomem');

    // 2. Vitória do Líder de Culto
    let cultState = createDeterministicState(['lobisomem', 'lider_culto', 'aldeao', 'aldeao']);
    cultState = revealAllRolesForModerator(cultState);
    cultState = startNight(cultState);
    cultState = submitNightStep(cultState, { targetIds: ['p3'] }); // lobo mata p3
    cultState = submitNightStep(cultState, { targetIds: ['p1'] }); // culto converte p1
    cultState = startDebate(cultState);
    cultState = startVoting(cultState);
    // Elimina p4 no dia -> sobram p1 (no culto) e p2 (líder do culto) -> Culto vence!
    cultState = submitDayVote(cultState, 'p4');
    expect(cultState.phase).toBe('game_over');
    expect(cultState.winner?.winner).toBe('lider_culto');

    // 3. Vitória da Vila ao eliminar o único Lobisomem
    let soloState = createDeterministicState([
      'lobisomem_solitario',
      'aldeao',
      'aldeao',
      'aldeao',
    ]);
    soloState = revealAllRolesForModerator(soloState);
    soloState = startNight(soloState);
    soloState = submitNightStep(soloState, { targetIds: ['p2'] });
    soloState = startDebate(soloState);
    soloState = startVoting(soloState);
    soloState = submitDayVote(soloState, 'p1');
    expect(soloState.phase).toBe('game_over');
    expect(soloState.winner?.winner).toBe('vila');
    expect(getAlivePlayers(soloState)).toHaveLength(2);
  });

  it('no modo passar_celular entra direto na Noite 1, une revelação e primeira ação e avisa convertido/aprendiz', () => {
    let state = createDeterministicState(
      ['cupido', 'lobisomem', 'aldeao', 'lobisomem_alfa', 'vidente_aprendiz', 'aldeao', 'aldeao', 'aldeao'],
      'passar_celular',
    );

    // Não existe rodada separada de revelação; entra direto em night_intro e ambos toggles de revelação são false por padrão
    expect(state.phase).toBe('night_intro');
    expect(state.config.revealVotedRole).toBe(false);
    expect(state.config.revealDeadRole).toBe(false);

    const revealedConfigMatch = createMatch({
      players: makePlayers(5),
      deck: { lobisomem: 1, vidente: 1, aldeao: 3 },
      config: {
        mode: 'moderador',
        presetId: 'personalizado',
        debateSeconds: 180,
        revealDeadRole: true,
      },
    });
    expect(revealedConfigMatch.config.revealDeadRole).toBe(true);

    // Inicia Noite 1: passa em ordem exata dos 8 jogadores
    state = startNight(state);
    expect(state.passTurnQueue).toEqual(['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7', 'p8']);

    // p1 (Cupido): faz a primeira ação (unir p3 e p5) no mesmo turno inicial
    expect(state.currentPassTurn?.playerId).toBe('p1');
    expect(state.currentPassTurn?.actionKind).toBe('cupido');
    state = submitPassNightTurn(state, { targetIds: ['p3', 'p5'] });

    // p2 (Lobisomem): vota em p6
    expect(state.currentPassTurn?.playerId).toBe('p2');
    expect(state.currentPassTurn?.actionKind).toBe('lobisomem');
    state = submitPassNightTurn(state, { targetIds: ['p6'] });

    // p3 (Aldeão amante): já vê seu par p5!
    expect(state.currentPassTurn?.playerId).toBe('p3');
    expect(state.currentPassTurn?.loverPartnerId).toBe('p5');
    state = submitPassNightTurn(state, {});

    // p4 (Lobisomem Alfa): vê voto parcial de p2, vota em p3 (empate 1x1 -> Alfa desempata para p3) e usa infecção!
    expect(state.currentPassTurn?.packVotesSoFar).toHaveLength(1);
    expect(state.currentPassTurn?.packVotesSoFar?.[0]?.targetId).toBe('p6');
    expect(state.currentPassTurn?.canAlphaInfect).toBe(true);
    state = submitPassNightTurn(state, { targetIds: ['p3'], alphaInfect: true });

    // p5 (Vidente Aprendiz amante) e p6..p8 (Aldeões)
    expect(state.currentPassTurn?.loverPartnerId).toBe('p3');
    state = submitPassNightTurn(state, {});
    state = submitPassNightTurn(state, {});
    state = submitPassNightTurn(state, {});
    state = submitPassNightTurn(state, {});

    // Amanhecer: p3 foi convertido em Lobisomem (ninguém morreu), report sinaliza conversão
    expect(state.phase).toBe('dawn_report');
    expect(state.dawnReport?.deadPlayerIds).toEqual([]);
    expect(state.dawnReport?.convertedToWolf).toBe(true);
    expect(state.players.find((p) => p.id === 'p3')?.currentRole).toBe('lobisomem');

    // Dia -> Noite 2: p3 recebe aviso privado de conversão apenas na 1ª noite convertido
    state = startDebate(state);
    state = startVoting(state);
    state = submitDayVote(state, null);
    state = startNight(state);
    state = submitPassNightTurn(state, {}); // p1
    state = submitPassNightTurn(state, { targetIds: ['p6'] }); // p2

    expect(state.currentPassTurn?.playerId).toBe('p3');
    expect(state.currentPassTurn?.actionKind).toBe('lobisomem');
    expect(state.currentPassTurn?.privateNotices?.some((n) => n.includes('Alcateia'))).toBe(true);
  });

  it('no modo passar_celular permite Bruxa antes dos lobos com cura preventiva e depois com vítima visível, além de espiã Menininha', () => {
    // 1. Bruxa sentada ANTES dos lobos
    let stateBefore = createDeterministicState(
      ['bruxa', 'lobisomem', 'aldeao', 'aldeao'],
      'passar_celular',
    );
    stateBefore = revealAllRolesForModerator(stateBefore);
    stateBefore = startNight(stateBefore);

    expect(stateBefore.currentPassTurn?.playerId).toBe('p1');
    expect(stateBefore.currentPassTurn?.wolvesStillPending).toBe(true);
    expect(stateBefore.currentPassTurn?.knownWolfAttackTargetId).toBeNull();
    // Usa Cura preventiva antes do voto dos lobos
    stateBefore = submitPassNightTurn(stateBefore, { witchHeal: true });
    stateBefore = submitPassNightTurn(stateBefore, { targetIds: ['p3'] });
    stateBefore = submitPassNightTurn(stateBefore, {});
    stateBefore = submitPassNightTurn(stateBefore, {});

    expect(stateBefore.phase).toBe('dawn_report');
    expect(stateBefore.dawnReport?.savedFromAttack).toBe(true);
    expect(stateBefore.dawnReport?.deadPlayerIds).toEqual([]);

    // 2. Bruxa sentada DEPOIS dos lobos + Menininha flagrada espiando
    let stateAfter = createDeterministicState(
      ['lobisomem', 'menininha', 'bruxa', 'aldeao'],
      'passar_celular',
    );
    stateAfter = revealAllRolesForModerator(stateAfter);
    stateAfter = startNight(stateAfter);

    const clue = rollGirlSpyClue(stateAfter, 'p2', () => 0.1);
    expect(clue.suspectIds).toHaveLength(2);
    expect(clue.caught).toBe(true);

    stateAfter = submitPassNightTurn(stateAfter, { targetIds: ['p4'] }); // lobo ataca p4
    stateAfter = submitPassNightTurn(stateAfter, { girlSpied: true, girlCaught: true }); // menininha flagrada

    expect(stateAfter.currentPassTurn?.playerId).toBe('p3');
    expect(stateAfter.currentPassTurn?.wolvesStillPending).toBe(false);
    expect(stateAfter.currentPassTurn?.knownWolfAttackTargetId).toBe('p4');
    stateAfter = submitPassNightTurn(stateAfter, { witchHeal: true }); // salva p4
    stateAfter = submitPassNightTurn(stateAfter, {}); // p4 passivo

    expect(stateAfter.phase).toBe('dawn_report');
    expect(stateAfter.dawnReport?.spyCaught).toBe(true);
    expect(stateAfter.dawnReport?.deadPlayerIds).toEqual(['p2']);
  });

  it('reordena jogadores entre rodadas com reorderMatchPlayers e ignora durante turnos ativos', () => {
    let state = createDeterministicState(
      ['lobisomem', 'vidente', 'guardiao', 'aldeao'],
      'passar_celular',
    );
    expect(state.phase).toBe('night_intro');
    expect(state.players.map((p) => p.id)).toEqual(['p1', 'p2', 'p3', 'p4']);

    // Reordena em night_intro antes de iniciar a noite
    state = reorderMatchPlayers(state, ['p3', 'p1', 'p4', 'p2']);
    expect(state.players.map((p) => p.id)).toEqual(['p3', 'p1', 'p4', 'p2']);

    // startNight segue a nova ordem exata na fila de turnos
    const activeNight = startNight(state);
    expect(activeNight.phase).toBe('night_step');
    expect(activeNight.passTurnQueue).toEqual(['p3', 'p1', 'p4', 'p2']);
    expect(activeNight.currentPassTurn?.playerId).toBe('p3');

    // Durante night_step em andamento não deve alterar a fila/ordem
    const ignoredDuringStep = reorderMatchPlayers(activeNight, ['p1', 'p2', 'p3', 'p4']);
    expect(ignoredDuringStep.players.map((p) => p.id)).toEqual(['p3', 'p1', 'p4', 'p2']);

    // Entre rodadas com jogador eliminado: preserva os ausentes do payload no final
    const withDead = {
      ...state,
      phase: 'dawn_report' as const,
      players: state.players.map((p) => (p.id === 'p4' ? { ...p, alive: false } : p)),
    };
    const reorderedAlive = reorderMatchPlayers(withDead, ['p2', 'p3', 'p1']);
    expect(reorderedAlive.players.map((p) => p.id)).toEqual(['p2', 'p3', 'p1', 'p4']);
  });

  it('diferencia Vidente (papel exato) da Vidente de Aura (apenas Lobisomem ou Inocente)', () => {
    let modState = createDeterministicState(
      ['lobisomem', 'vidente', 'vidente_aura', 'bruxa', 'aldeao'],
      'moderador',
    );
    modState = revealAllRolesForModerator(modState);
    modState = startNight(modState);
    expect(modState.nightQueue).toEqual(['lobisomens', 'bruxa', 'vidente', 'vidente_aura']);

    modState = submitNightStep(modState, { targetIds: ['p5'] }); // lobos
    modState = submitNightStep(modState, {}); // bruxa
    expect(modState.currentNightStep?.step).toBe('vidente');
    modState = submitNightStep(modState, { targetIds: ['p4'] }); // Vidente vê Bruxa
    expect(modState.currentNightStep?.step).toBe('vidente_aura');
    modState = submitNightStep(modState, { targetIds: ['p4'] }); // Vidente de Aura vê Inocente

    const seerEvent = modState.events.find((e) => e.type === 'vidente');
    const auraEvent = modState.events.find((e) => e.type === 'vidente_aura');
    expect(seerEvent?.text).toContain('Bruxa');
    expect(auraEvent?.text).toContain('Inocente');

    let passState = createDeterministicState(
      ['lobisomem', 'vidente', 'vidente_aura', 'aldeao'],
      'passar_celular',
    );
    passState = startNight(passState);
    passState = submitPassNightTurn(passState, { targetIds: ['p4'] });
    expect(passState.currentPassTurn?.actionKind).toBe('vidente');
    passState = submitPassNightTurn(passState, { targetIds: ['p1'] });
    expect(passState.currentPassTurn?.actionKind).toBe('vidente_aura');
    passState = submitPassNightTurn(passState, { targetIds: ['p1'] });
    passState = submitPassNightTurn(passState, {});

    expect(passState.events.find((e) => e.type === 'vidente')?.text).toContain('Lobisomem');
    expect(passState.events.find((e) => e.type === 'vidente_aura')?.text).toContain('Lobisomem');
  });
});
