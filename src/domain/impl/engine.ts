import type {
  CreateMatchOptions,
  DawnReport,
  GameState,
  NightStepState,
  NightStepSubmission,
  NightStepType,
  PassNightActionKind,
  PassNightTurnState,
  PassNightTurnSubmission,
  PlayerState,
  RoleDeck,
  RoleId,
  RoundEvent,
  WinnerResult,
} from '../api/types';
import { ROLE_IDS, getRoleDefinition, isPackWolfRole } from './roles';
import { countDeckCards } from './presets';

function shuffleList<T>(items: T[], rng: () => number): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = copy[i]!;
    copy[i] = copy[j]!;
    copy[j] = tmp;
  }
  return copy;
}

function expandDeck(deck: RoleDeck): RoleId[] {
  const cards: RoleId[] = [];
  for (const roleId of ROLE_IDS) {
    const qty = Math.max(0, Math.floor(deck[roleId] ?? 0));
    for (let i = 0; i < qty; i++) {
      cards.push(roleId);
    }
  }
  return cards;
}

function makeEvent(
  round: number,
  phase: 'noite' | 'dia',
  type: string,
  text: string,
  playerIds: string[] = [],
): RoundEvent {
  return {
    id: `${round}-${phase}-${type}-${Math.random().toString(36).slice(2, 8)}`,
    round,
    phase,
    type,
    text,
    playerIds,
  };
}

export function getAlivePlayers(state: GameState): PlayerState[] {
  return state.players.filter((p) => p.alive);
}

function getPlayer(players: PlayerState[], id: string | null | undefined): PlayerState | undefined {
  if (!id) return undefined;
  return players.find((p) => p.id === id);
}

function isWolfAlignedForWin(player: PlayerState): boolean {
  return isPackWolfRole(player.currentRole) || player.wolfInfected;
}

function linkLoversPair(
  players: PlayerState[],
  events: RoundEvent[],
  round: number,
  idA: string,
  idB: string,
): { players: PlayerState[]; events: RoundEvent[] } {
  if (!idA || !idB || idA === idB) {
    throw new Error('O Cupido precisa escolher 2 jogadores distintos.');
  }
  const playerA = getPlayer(players, idA);
  const playerB = getPlayer(players, idB);
  if (!playerA?.alive || !playerB?.alive) {
    throw new Error('Os dois Amantes escolhidos precisam estar vivos.');
  }
  const nextPlayers = players.map((p) => {
    if (p.id === idA) return { ...p, isLover: true, loverPartnerId: idB };
    if (p.id === idB) return { ...p, isLover: true, loverPartnerId: idA };
    return p;
  });
  const nextEvents = [
    ...events,
    makeEvent(round, 'noite', 'cupido', 'O Cupido uniu dois Amantes em segredo.', [idA, idB]),
  ];
  return { players: nextPlayers, events: nextEvents };
}

function resolveWolfTargetFromVotes(
  players: PlayerState[],
  wolfVotes: Record<string, string>,
): string | null {
  const counts = new Map<string, number>();
  const lastOrder = new Map<string, number>();
  const alphaWolf = players.find((p) => p.alive && p.currentRole === 'lobisomem_alfa');
  const alphaVote = alphaWolf ? wolfVotes[alphaWolf.id] : undefined;

  let order = 0;
  for (const p of players) {
    const targetId = wolfVotes[p.id];
    if (!targetId) continue;
    counts.set(targetId, (counts.get(targetId) ?? 0) + 1);
    lastOrder.set(targetId, order++);
  }
  for (const [wolfId, targetId] of Object.entries(wolfVotes)) {
    if (players.some((p) => p.id === wolfId)) continue;
    counts.set(targetId, (counts.get(targetId) ?? 0) + 1);
    lastOrder.set(targetId, order++);
  }

  if (counts.size === 0) return null;

  const maxCount = Math.max(...counts.values());
  const tiedTargets = Array.from(counts.entries())
    .filter(([, c]) => c === maxCount)
    .map(([id]) => id);

  if (tiedTargets.length === 1) return tiedTargets[0]!;
  if (alphaVote && tiedTargets.includes(alphaVote)) return alphaVote;

  let latestTarget = tiedTargets[0]!;
  let highestOrder = lastOrder.get(latestTarget) ?? -1;
  for (const targetId of tiedTargets) {
    const targetOrder = lastOrder.get(targetId) ?? -1;
    if (targetOrder > highestOrder) {
      highestOrder = targetOrder;
      latestTarget = targetId;
    }
  }
  return latestTarget;
}

export function evaluateWinner(state: GameState): WinnerResult | null {
  const alive = getAlivePlayers(state);

  // 1. Bobo da Corte venceu ao ser linchado no voto do dia
  if (state.lastLynchedPlayerId) {
    const lynched = getPlayer(state.players, state.lastLynchedPlayerId);
    if (lynched && lynched.currentRole === 'bobo_da_corte') {
      return {
        winner: 'bobo_da_corte',
        title: 'Vitória do Bobo da Corte!',
        reason: `${lynched.name} convenceu a vila a eliminá-lo na votação do dia e venceu sozinho.`,
        winnerPlayerIds: [lynched.id],
      };
    }
  }

  // 2. Amantes como únicos 2 sobreviventes
  if (alive.length === 2 && alive[0]!.isLover && alive[1]!.isLover && alive[0]!.loverPartnerId === alive[1]!.id) {
    return {
      winner: 'amantes',
      title: 'Vitória dos Amantes!',
      reason: `${alive[0]!.name} e ${alive[1]!.name} sobreviveram juntos até o fim da vila.`,
      winnerPlayerIds: [alive[0]!.id, alive[1]!.id],
    };
  }

  // 3. Líder de Culto converteu todos os vivos
  const cultLeaderAlive = alive.find((p) => p.currentRole === 'lider_culto');
  if (cultLeaderAlive && alive.length > 0 && alive.every((p) => p.inCult)) {
    return {
      winner: 'lider_culto',
      title: 'Vitória do Líder de Culto!',
      reason: `Todos os sobreviventes da vila agora seguem o culto de ${cultLeaderAlive.name}.`,
      winnerPlayerIds: [cultLeaderAlive.id],
    };
  }

  const aliveWolves = alive.filter((p) => isWolfAlignedForWin(p));
  const aliveNonWolves = alive.filter((p) => !isWolfAlignedForWin(p));

  // 4. Vila eliminou todos os lobisomens
  if (aliveWolves.length === 0) {
    const villageWinners = state.players
      .filter((p) => !isWolfAlignedForWin(p) && p.currentRole !== 'lacaio' && p.currentRole !== 'bobo_da_corte' && p.currentRole !== 'lider_culto')
      .map((p) => p.id);
    return {
      winner: 'vila',
      title: 'Vitória da Vila!',
      reason: 'Todos os lobisomens foram eliminados e a vila está a salvo.',
      winnerPlayerIds: villageWinners,
    };
  }

  // 5. Paridade da alcateia (lobos >= não-lobos)
  if (aliveWolves.length >= aliveNonWolves.length) {
    if (aliveWolves.length === 1 && aliveWolves[0]!.currentRole === 'lobisomem_solitario') {
      return {
        winner: 'lobisomem_solitario',
        title: 'Vitória do Lobisomem Solitário!',
        reason: `${aliveWolves[0]!.name} dominou a vila e terminou como o único lobisomem vivo.`,
        winnerPlayerIds: [aliveWolves[0]!.id],
      };
    }

    const packIds = state.players
      .filter((p) => isWolfAlignedForWin(p) || p.currentRole === 'lacaio')
      .map((p) => p.id);
    return {
      winner: 'alcateia',
      title: 'Vitória da Alcateia!',
      reason: 'Os lobisomens igualaram os sobreviventes da vila e dominaram a noite.',
      winnerPlayerIds: packIds,
    };
  }

  return null;
}

function buildNightStepState(state: GameState, step: NightStepType): NightStepState {
  const alive = getAlivePlayers(state);
  const wolves = alive.filter((p) => isWolfAlignedForWin(p));

  switch (step) {
    case 'cupido': {
      const cupids = alive.filter((p) => p.currentRole === 'cupido');
      return {
        step,
        activePlayerIds: cupids.map((p) => p.id),
        title: 'Cupido',
        subtitle: 'Escolha 2 jogadores para unir como Amantes nesta partida.',
        requiresTargetCount: 2,
      };
    }
    case 'amantes_reconhecimento': {
      const pair = state.nightChoices.cupidPair ?? [];
      return {
        step,
        activePlayerIds: pair,
        title: 'Os Amantes',
        subtitle: 'Os dois amantes abrem os olhos e se reconhecem em silêncio.',
        requiresTargetCount: 0,
      };
    }
    case 'macons': {
      const masons = alive.filter((p) => p.currentRole === 'macom');
      return {
        step,
        activePlayerIds: masons.map((p) => p.id),
        title: 'Maçons',
        subtitle: 'Os Maçons abrem os olhos e confirmam quem é confiável na vila.',
        requiresTargetCount: 0,
      };
    }
    case 'lacaio': {
      const minions = alive.filter((p) => p.currentRole === 'lacaio');
      return {
        step,
        activePlayerIds: minions.map((p) => p.id),
        title: 'Lacaio',
        subtitle: 'O Lacaio descobre quem são os lobisomens que ele deve ajudar.',
        requiresTargetCount: 0,
      };
    }
    case 'guardiao': {
      const guardians = alive.filter((p) => p.currentRole === 'guardiao');
      return {
        step,
        activePlayerIds: guardians.map((p) => p.id),
        title: 'Guardião',
        subtitle: state.lastGuardianTargetId
          ? 'Escolha 1 pessoa para proteger hoje (não pode repetir o alvo da noite passada).'
          : 'Escolha 1 pessoa para proteger contra o ataque dos lobos.',
        requiresTargetCount: 1,
      };
    }
    case 'lobisomens': {
      return {
        step,
        activePlayerIds: wolves.map((p) => p.id),
        title: 'Alcateia (Lobisomens)',
        subtitle: 'Os lobisomens escolhem juntos quem será atacado esta noite.',
        requiresTargetCount: 1,
      };
    }
    case 'lobisomem_alfa': {
      const alphas = alive.filter((p) => p.currentRole === 'lobisomem_alfa');
      return {
        step,
        activePlayerIds: alphas.map((p) => p.id),
        title: 'Lobisomem Alfa',
        subtitle: 'Deseja usar sua infecção única para transformar a vítima em lobisomem?',
        requiresTargetCount: 0,
        optional: true,
        witchAttackedTargetId: state.nightChoices.wolfTargetId ?? null,
      };
    }
    case 'bruxa': {
      const witches = alive.filter((p) => p.currentRole === 'bruxa');
      return {
        step,
        activePlayerIds: witches.map((p) => p.id),
        title: 'Bruxa',
        subtitle: 'Veja se quer usar sua poção de cura ou sua poção de veneno.',
        requiresTargetCount: 0,
        optional: true,
        witchAttackedTargetId: !state.witchHealUsed ? (state.nightChoices.wolfTargetId ?? null) : null,
      };
    }
    case 'vidente': {
      const seers = alive.filter((p) => p.currentRole === 'vidente');
      return {
        step,
        activePlayerIds: seers.map((p) => p.id),
        title: 'Vidente',
        subtitle: 'Escolha 1 jogador para revelar exatamente qual função ele tem na partida.',
        requiresTargetCount: 1,
      };
    }
    case 'vidente_aura': {
      const auraSeers = alive.filter((p) => p.currentRole === 'vidente_aura');
      return {
        step,
        activePlayerIds: auraSeers.map((p) => p.id),
        title: 'Vidente de Aura',
        subtitle: 'Escolha 1 jogador para saber apenas se ele é Lobisomem ou Inocente.',
        requiresTargetCount: 1,
      };
    }
    case 'lider_culto': {
      const leaders = alive.filter((p) => p.currentRole === 'lider_culto');
      return {
        step,
        activePlayerIds: leaders.map((p) => p.id),
        title: 'Líder de Culto',
        subtitle: 'Escolha 1 jogador vivo para converter ao seu culto.',
        requiresTargetCount: 1,
      };
    }
  }
}

function buildInitialNightQueue(state: GameState): NightStepType[] {
  const alive = getAlivePlayers(state);
  const queue: NightStepType[] = [];

  if (state.round === 1) {
    if (alive.some((p) => p.currentRole === 'cupido')) {
      queue.push('cupido');
    }
    if (alive.some((p) => p.currentRole === 'macom')) {
      queue.push('macons');
    }
    if (alive.some((p) => p.currentRole === 'lacaio')) {
      queue.push('lacaio');
    }
  }

  if (alive.some((p) => p.currentRole === 'guardiao')) {
    queue.push('guardiao');
  }
  if (alive.some((p) => isWolfAlignedForWin(p))) {
    queue.push('lobisomens');
  }
  if (
    alive.some((p) => p.currentRole === 'bruxa') &&
    (!state.witchHealUsed || !state.witchPoisonUsed)
  ) {
    queue.push('bruxa');
  }
  if (alive.some((p) => p.currentRole === 'vidente')) {
    queue.push('vidente');
  }
  if (alive.some((p) => p.currentRole === 'vidente_aura')) {
    queue.push('vidente_aura');
  }
  if (alive.some((p) => p.currentRole === 'lider_culto')) {
    queue.push('lider_culto');
  }

  return queue;
}

function buildPassNightTurnState(
  state: GameState,
  playerId: string,
  turnIndex: number,
): PassNightTurnState {
  const player = getPlayer(state.players, playerId);
  if (!player) {
    throw new Error('Jogador do turno noturno não encontrado.');
  }

  const alive = getAlivePlayers(state);
  const privateNotices: string[] = [];

  if (player.wolfInfected && !state.notifiedConvertedIds.includes(player.id)) {
    privateNotices.push('🐺 Você foi mordido(a) na última noite e agora faz parte da Alcateia!');
  }
  if (
    player.initialRole === 'vidente_aprendiz' &&
    player.currentRole === 'vidente' &&
    !state.notifiedPromotedIds.includes(player.id)
  ) {
    privateNotices.push(
      '🔮 A Vidente caiu! Você assumiu os poderes da Vidente e já pode investigar nesta noite.',
    );
  }
  if (player.currentRole === 'anciao' && player.elderShieldUsed) {
    privateNotices.push(
      '🪵 Seu escudo do Ancião já absorveu um ataque noturno; o próximo ataque será fatal.',
    );
  }

  const loverPartnerId = player.isLover ? (player.loverPartnerId ?? null) : null;
  const aliveWolves = alive.filter((p) => isWolfAlignedForWin(p));
  const aliveMasons = alive.filter((p) => p.currentRole === 'macom');

  const makeTurn = (
    actionKind: PassNightActionKind,
    title: string,
    subtitle: string,
    requiresTargetCount: 0 | 1 | 2,
    extra: Partial<PassNightTurnState> = {},
  ): PassNightTurnState => ({
    playerId: player.id,
    roleId: player.currentRole,
    actionKind,
    title,
    subtitle,
    requiresTargetCount,
    loverPartnerId,
    ...(privateNotices.length > 0 ? { privateNotices } : {}),
    ...extra,
  });

  if (isWolfAlignedForWin(player)) {
    const votes = state.nightChoices.wolfVotes ?? {};
    const packVotesSoFar = Object.entries(votes).map(([wolfId, targetId]) => ({
      wolfId,
      wolfName: getPlayer(state.players, wolfId)?.name ?? 'Lobisomem',
      targetId,
      targetName: getPlayer(state.players, targetId)?.name ?? 'Alvo',
    }));
    return makeTurn(
      'lobisomem',
      'Alcateia — Ataque Noturno',
      'Escolha em segredo quem a alcateia deve atacar esta noite.',
      1,
      {
        knownAllyIds: aliveWolves.map((w) => w.id),
        packVotesSoFar,
        canAlphaInfect: player.currentRole === 'lobisomem_alfa' && !state.alphaInfectionUsed,
      },
    );
  }

  if (player.currentRole === 'cupido' && state.round === 1 && !state.players.some((p) => p.isLover)) {
    return makeTurn(
      'cupido',
      'Cupido',
      'Escolha 2 jogadores para unir como Amantes nesta partida.',
      2,
    );
  }

  if (player.currentRole === 'guardiao') {
    return makeTurn(
      'guardiao',
      'Guardião',
      state.lastGuardianTargetId
        ? 'Escolha 1 pessoa para proteger hoje (não pode repetir o alvo da noite passada).'
        : 'Escolha 1 pessoa para proteger contra o ataque dos lobos.',
      1,
    );
  }

  if (player.currentRole === 'bruxa' && (!state.witchHealUsed || !state.witchPoisonUsed)) {
    const remainingIds = state.passTurnQueue.slice(turnIndex + 1);
    const wolvesStillPending = remainingIds.some((id) => {
      const rp = getPlayer(state.players, id);
      return rp ? isWolfAlignedForWin(rp) : false;
    });
    const knownWolfAttackTargetId =
      !wolvesStillPending && !state.witchHealUsed
        ? resolveWolfTargetFromVotes(state.players, state.nightChoices.wolfVotes ?? {})
        : null;

    return makeTurn(
      'bruxa',
      'Bruxa',
      wolvesStillPending
        ? 'Os lobos ainda vão agir nesta noite. Você pode usar sua Cura preventiva ou seu Veneno.'
        : 'Veja se quer usar sua poção de cura ou sua poção de veneno.',
      0,
      {
        wolvesStillPending,
        knownWolfAttackTargetId,
      },
    );
  }

  if (player.currentRole === 'vidente') {
    return makeTurn(
      'vidente',
      'Vidente',
      'Escolha 1 jogador para revelar exatamente qual função ele tem na partida.',
      1,
    );
  }

  if (player.currentRole === 'vidente_aura') {
    return makeTurn(
      'vidente_aura',
      'Vidente de Aura',
      'Escolha 1 jogador para saber apenas se ele é Lobisomem ou Inocente.',
      1,
    );
  }

  if (player.currentRole === 'lider_culto') {
    const hasConvertible = alive.some((p) => !p.inCult);
    return makeTurn(
      'lider_culto',
      'Líder de Culto',
      hasConvertible
        ? 'Escolha 1 jogador vivo para converter ao seu culto.'
        : 'Todos os sobreviventes já fazem parte do seu culto.',
      hasConvertible ? 1 : 0,
    );
  }

  if (player.currentRole === 'macom') {
    return makeTurn(
      state.round === 1 ? 'macom' : 'passivo',
      state.round === 1 ? 'Maçons' : 'Turno Secreto (Maçom)',
      state.round === 1
        ? 'Reconheça quem são os outros Maçons inocentes na roda.'
        : 'Nenhum poder ativo agora. Você pode fazer um palpite secreto para disfarce e passar o celular.',
      0,
      {
        knownAllyIds: aliveMasons.map((m) => m.id),
      },
    );
  }

  if (player.currentRole === 'lacaio') {
    return makeTurn(
      state.round === 1 ? 'lacaio' : 'passivo',
      state.round === 1 ? 'Lacaio' : 'Turno Secreto (Lacaio)',
      state.round === 1
        ? 'Veja em segredo quem são os Lobisomens que você ajuda na vila.'
        : 'Nenhum poder ativo agora. Você pode simular uma escolha para disfarce e ajudar os lobos no dia.',
      0,
      {
        knownAllyIds: aliveWolves.map((w) => w.id),
      },
    );
  }

  if (player.currentRole === 'menininha') {
    return makeTurn(
      'menininha',
      'Menininha',
      'Você pode espiar nas sombras para obter uma pista de 2 suspeitos (arriscado!) ou ficar quieta em segurança.',
      0,
    );
  }

  return makeTurn(
    'passivo',
    'Turno Secreto',
    'Você não tem ação obrigatória à noite. Se quiser, toque em alguém como disfarce para despistar olhares e passe o celular.',
    0,
  );
}

export function createMatch(options: CreateMatchOptions): GameState {
  const { players, deck, config, rng = Math.random } = options;
  if (players.length < 4) {
    throw new Error('São necessários pelo menos 4 jogadores para iniciar.');
  }

  const cards = expandDeck(deck);
  if (cards.length !== players.length) {
    throw new Error(
      `Quantidade de cartas (${cards.length}) diferente do número de jogadores (${players.length}).`,
    );
  }
  if (countDeckCards(deck) === 0 || !cards.some((role) => isPackWolfRole(role))) {
    throw new Error('O conjunto precisa conter pelo menos 1 Lobisomem.');
  }

  const shuffledRoles = shuffleList(cards, rng);
  const playerStates: PlayerState[] = players.map((p, idx) => {
    const role = shuffledRoles[idx]!;
    return {
      id: p.id,
      name: p.name.trim() || `Jogador ${idx + 1}`,
      avatar: p.avatar,
      initialRole: role,
      currentRole: role,
      alive: true,
      isLover: false,
      inCult: role === 'lider_culto',
      elderShieldUsed: false,
      wolfInfected: false,
    };
  });

  const isPassPhoneMode = config.mode === 'passar_celular';

  return {
    matchId: `match-${Date.now().toString(36)}`,
    config: {
      ...config,
      revealVotedRole: Boolean(config.revealVotedRole),
      revealDeadRole: Boolean(config.revealDeadRole),
    },
    phase: isPassPhoneMode ? 'night_intro' : 'role_reveal',
    round: 1,
    players: playerStates,
    revealIndex: isPassPhoneMode ? playerStates.length : 0,
    nightQueue: [],
    nightStepIndex: 0,
    currentNightStep: null,
    passTurnQueue: [],
    passTurnIndex: 0,
    currentPassTurn: null,
    notifiedConvertedIds: [],
    notifiedPromotedIds: [],
    nightChoices: {},
    lastGuardianTargetId: null,
    alphaInfectionUsed: false,
    witchHealUsed: false,
    witchPoisonUsed: false,
    dawnReport: null,
    pendingHunterIds: [],
    nextPhaseAfterHunter: null,
    lastLynchedPlayerId: null,
    events: [makeEvent(1, 'noite', 'match_start', `Partida iniciada com ${players.length} jogadores.`)],
    winner: null,
  };
}

export function markRoleRevealed(
  state: GameState,
  options?: { cupidPair?: [string, string] },
): GameState {
  if (state.phase !== 'role_reveal') return state;

  let nextPlayers = state.players;
  let nextEvents = state.events;
  const currentPlayer = state.players[state.revealIndex];

  if (
    state.config.mode === 'passar_celular' &&
    options?.cupidPair &&
    currentPlayer?.currentRole === 'cupido' &&
    !state.players.some((p) => p.isLover)
  ) {
    const linked = linkLoversPair(
      nextPlayers,
      nextEvents,
      state.round,
      options.cupidPair[0],
      options.cupidPair[1],
    );
    nextPlayers = linked.players;
    nextEvents = linked.events;
  }

  const nextIndex = state.revealIndex + 1;
  if (nextIndex >= nextPlayers.length) {
    return {
      ...state,
      players: nextPlayers,
      events: nextEvents,
      revealIndex: nextPlayers.length,
      phase: 'night_intro',
    };
  }
  return {
    ...state,
    players: nextPlayers,
    events: nextEvents,
    revealIndex: nextIndex,
  };
}

export function revealAllRolesForModerator(state: GameState): GameState {
  if (state.phase !== 'role_reveal') return state;
  return {
    ...state,
    revealIndex: state.players.length,
    phase: 'night_intro',
  };
}

export function startNight(state: GameState): GameState {
  if (state.config.mode === 'passar_celular') {
    const passTurnQueue = getAlivePlayers(state).map((p) => p.id);
    const baseState: GameState = {
      ...state,
      phase: passTurnQueue.length > 0 ? 'night_step' : 'dawn_report',
      nightQueue: [],
      nightStepIndex: 0,
      currentNightStep: null,
      passTurnQueue,
      passTurnIndex: 0,
      currentPassTurn: null,
      nightChoices: {},
      dawnReport: null,
      lastLynchedPlayerId: null,
    };

    if (passTurnQueue.length === 0) {
      return resolveNightToDawn(baseState);
    }

    return {
      ...baseState,
      currentPassTurn: buildPassNightTurnState(baseState, passTurnQueue[0]!, 0),
    };
  }

  const queue = buildInitialNightQueue(state);
  const baseState: GameState = {
    ...state,
    phase: queue.length > 0 ? 'night_step' : 'dawn_report',
    nightQueue: queue,
    nightStepIndex: 0,
    passTurnQueue: [],
    passTurnIndex: 0,
    currentPassTurn: null,
    nightChoices: {},
    dawnReport: null,
    lastLynchedPlayerId: null,
  };

  if (queue.length === 0) {
    return resolveNightToDawn(baseState);
  }

  return {
    ...baseState,
    currentNightStep: buildNightStepState(baseState, queue[0]!),
  };
}

function recordSeerEvent(
  events: RoundEvent[],
  round: number,
  players: PlayerState[],
  targetId: string,
  mode: 'exact' | 'aura',
): void {
  const target = getPlayer(players, targetId);
  if (mode === 'exact') {
    const roleName = target ? getRoleDefinition(target.currentRole).name : 'Desconhecido';
    events.push(
      makeEvent(
        round,
        'noite',
        'vidente',
        `Vidente investigou ${target?.name ?? 'um jogador'} (${roleName}).`,
        [targetId],
      ),
    );
    return;
  }
  const isWolf = target ? isWolfAlignedForWin(target) : false;
  events.push(
    makeEvent(
      round,
      'noite',
      'vidente_aura',
      `Vidente de Aura investigou ${target?.name ?? 'um jogador'} (${isWolf ? 'Lobisomem' : 'Inocente'}).`,
      [targetId],
    ),
  );
}

export function submitNightStep(state: GameState, submission: NightStepSubmission): GameState {
  if (state.phase !== 'night_step' || !state.currentNightStep) {
    return state;
  }

  const currentStep = state.currentNightStep.step;
  let nextPlayers = state.players;
  const nextQueue = [...state.nightQueue];
  const nextChoices = { ...state.nightChoices };
  let nextEvents = [...state.events];
  let witchHealUsed = state.witchHealUsed;
  let witchPoisonUsed = state.witchPoisonUsed;

  const targets = submission.targetIds ?? [];

  switch (currentStep) {
    case 'cupido': {
      const [idA, idB] = [targets[0] ?? '', targets[1] ?? ''];
      const linked = linkLoversPair(nextPlayers, nextEvents, state.round, idA, idB);
      nextPlayers = linked.players;
      nextEvents = linked.events;
      nextChoices.cupidPair = [idA, idB];
      nextQueue.splice(state.nightStepIndex + 1, 0, 'amantes_reconhecimento');
      break;
    }
    case 'amantes_reconhecimento':
    case 'macons':
    case 'lacaio':
      break;
    case 'guardiao': {
      const targetId = targets[0] ?? null;
      if (!targetId) {
        throw new Error('O Guardião precisa escolher 1 jogador para proteger.');
      }
      if (state.lastGuardianTargetId && targetId === state.lastGuardianTargetId) {
        throw new Error('O Guardião não pode proteger a mesma pessoa duas noites seguidas.');
      }
      nextChoices.guardianTargetId = targetId;
      break;
    }
    case 'lobisomens': {
      const targetId = targets[0] ?? null;
      if (!targetId) {
        throw new Error('A alcateia precisa escolher 1 vítima.');
      }
      nextChoices.wolfTargetId = targetId;
      if (submission.caughtSpyId) {
        nextChoices.caughtSpyId = submission.caughtSpyId;
      }

      const hasUnusedAlpha =
        !state.alphaInfectionUsed &&
        getAlivePlayers({ ...state, players: nextPlayers }).some((p) => p.currentRole === 'lobisomem_alfa');
      if (hasUnusedAlpha) {
        nextQueue.splice(state.nightStepIndex + 1, 0, 'lobisomem_alfa');
      }
      break;
    }
    case 'lobisomem_alfa': {
      if (submission.alphaInfect && !state.alphaInfectionUsed) {
        nextChoices.alphaInfect = true;
      }
      break;
    }
    case 'bruxa': {
      if (submission.witchHeal && !witchHealUsed && nextChoices.wolfTargetId) {
        nextChoices.witchHeal = true;
        witchHealUsed = true;
      }
      if (submission.witchPoisonTargetId && !witchPoisonUsed) {
        nextChoices.witchPoisonTargetId = submission.witchPoisonTargetId;
        witchPoisonUsed = true;
      }
      break;
    }
    case 'vidente': {
      const targetId = targets[0] ?? null;
      if (!targetId) {
        throw new Error('A Vidente precisa escolher 1 jogador para investigar.');
      }
      nextChoices.seerTargetId = targetId;
      recordSeerEvent(nextEvents, state.round, nextPlayers, targetId, 'exact');
      break;
    }
    case 'vidente_aura': {
      const targetId = targets[0] ?? null;
      if (!targetId) {
        throw new Error('A Vidente de Aura precisa escolher 1 jogador para investigar.');
      }
      nextChoices.auraSeerTargetId = targetId;
      recordSeerEvent(nextEvents, state.round, nextPlayers, targetId, 'aura');
      break;
    }
    case 'lider_culto': {
      const targetId = targets[0] ?? null;
      if (!targetId) {
        throw new Error('O Líder de Culto precisa escolher 1 jogador para converter.');
      }
      nextChoices.cultTargetId = targetId;
      break;
    }
  }

  const nextIndex = state.nightStepIndex + 1;
  const updatedState: GameState = {
    ...state,
    players: nextPlayers,
    nightQueue: nextQueue,
    nightStepIndex: nextIndex,
    nightChoices: nextChoices,
    witchHealUsed,
    witchPoisonUsed,
    events: nextEvents,
  };

  if (nextIndex >= nextQueue.length) {
    return resolveNightToDawn(updatedState);
  }

  return {
    ...updatedState,
    currentNightStep: buildNightStepState(updatedState, nextQueue[nextIndex]!),
  };
}

export function rollGirlSpyClue(
  state: GameState,
  girlPlayerId: string,
  rng: () => number = Math.random,
): { suspectIds: string[]; caught: boolean } {
  const alive = getAlivePlayers(state).filter((p) => p.id !== girlPlayerId);
  const wolves = alive.filter((p) => isWolfAlignedForWin(p));
  const innocents = alive.filter((p) => !isWolfAlignedForWin(p));
  const pickedWolf = wolves.length > 0 ? wolves[Math.floor(rng() * wolves.length)] : undefined;
  const pickedInnocent =
    innocents.length > 0 ? innocents[Math.floor(rng() * innocents.length)] : undefined;

  const rawPair = [pickedWolf?.id, pickedInnocent?.id].filter((id): id is string => Boolean(id));
  if (rawPair.length < 2) {
    const extra = alive.find((p) => !rawPair.includes(p.id));
    if (extra) rawPair.push(extra.id);
  }

  const suspectIds = rawPair.length === 2 && rng() < 0.5 ? [rawPair[1]!, rawPair[0]!] : rawPair;
  return {
    suspectIds,
    caught: rng() < 0.35,
  };
}

export function submitPassNightTurn(
  state: GameState,
  submission: PassNightTurnSubmission,
): GameState {
  if (state.phase !== 'night_step' || !state.currentPassTurn) {
    return state;
  }

  const turn = state.currentPassTurn;
  let nextPlayers = state.players;
  const nextChoices = { ...state.nightChoices };
  let nextEvents = [...state.events];
  let witchHealUsed = state.witchHealUsed;
  let witchPoisonUsed = state.witchPoisonUsed;
  const targets = submission.targetIds ?? [];

  switch (turn.actionKind) {
    case 'cupido': {
      const [idA, idB] = [targets[0] ?? '', targets[1] ?? ''];
      const linked = linkLoversPair(nextPlayers, nextEvents, state.round, idA, idB);
      nextPlayers = linked.players;
      nextEvents = linked.events;
      nextChoices.cupidPair = [idA, idB];
      break;
    }
    case 'guardiao': {
      const targetId = targets[0] ?? null;
      if (!targetId) {
        throw new Error('O Guardião precisa escolher 1 jogador para proteger.');
      }
      if (state.lastGuardianTargetId && targetId === state.lastGuardianTargetId) {
        throw new Error('O Guardião não pode proteger a mesma pessoa duas noites seguidas.');
      }
      nextChoices.guardianTargetId = targetId;
      break;
    }
    case 'lobisomem': {
      const targetId = targets[0] ?? null;
      if (!targetId) {
        throw new Error('Escolha 1 jogador para o voto da alcateia.');
      }
      const nextVotes = { ...(nextChoices.wolfVotes ?? {}), [turn.playerId]: targetId };
      nextChoices.wolfVotes = nextVotes;
      nextChoices.wolfTargetId = resolveWolfTargetFromVotes(nextPlayers, nextVotes);
      if (turn.canAlphaInfect && submission.alphaInfect && !state.alphaInfectionUsed) {
        nextChoices.alphaInfect = true;
      }
      break;
    }
    case 'bruxa': {
      if (submission.witchHeal && !witchHealUsed) {
        nextChoices.witchHeal = true;
        witchHealUsed = true;
      }
      if (submission.witchPoisonTargetId && !witchPoisonUsed) {
        nextChoices.witchPoisonTargetId = submission.witchPoisonTargetId;
        witchPoisonUsed = true;
      }
      break;
    }
    case 'vidente': {
      const targetId = targets[0] ?? null;
      if (!targetId) {
        throw new Error('A Vidente precisa escolher 1 jogador para investigar.');
      }
      nextChoices.seerTargetId = targetId;
      recordSeerEvent(nextEvents, state.round, nextPlayers, targetId, 'exact');
      break;
    }
    case 'vidente_aura': {
      const targetId = targets[0] ?? null;
      if (!targetId) {
        throw new Error('A Vidente de Aura precisa escolher 1 jogador para investigar.');
      }
      nextChoices.auraSeerTargetId = targetId;
      recordSeerEvent(nextEvents, state.round, nextPlayers, targetId, 'aura');
      break;
    }
    case 'lider_culto': {
      if (turn.requiresTargetCount === 1) {
        const targetId = targets[0] ?? null;
        if (!targetId) {
          throw new Error('O Líder de Culto precisa escolher 1 jogador para converter.');
        }
        const target = getPlayer(nextPlayers, targetId);
        if (!target || !target.alive || target.inCult) {
          throw new Error('Escolha 1 sobrevivente que ainda não pertença ao culto.');
        }
        nextChoices.cultTargetId = targetId;
      }
      break;
    }
    case 'menininha': {
      if (submission.girlSpied && submission.girlCaught) {
        nextChoices.caughtSpyId = turn.playerId;
      }
      break;
    }
    case 'macom':
    case 'lacaio':
    case 'passivo':
      break;
  }

  const actingPlayer = getPlayer(nextPlayers, turn.playerId);
  const nextNotifiedConvertedIds =
    actingPlayer?.wolfInfected && !state.notifiedConvertedIds.includes(turn.playerId)
      ? [...state.notifiedConvertedIds, turn.playerId]
      : state.notifiedConvertedIds;
  const nextNotifiedPromotedIds =
    actingPlayer?.initialRole === 'vidente_aprendiz' &&
    actingPlayer.currentRole === 'vidente' &&
    !state.notifiedPromotedIds.includes(turn.playerId)
      ? [...state.notifiedPromotedIds, turn.playerId]
      : state.notifiedPromotedIds;

  const nextPassIndex = state.passTurnIndex + 1;
  const updatedState: GameState = {
    ...state,
    players: nextPlayers,
    passTurnIndex: nextPassIndex,
    nightChoices: nextChoices,
    witchHealUsed,
    witchPoisonUsed,
    notifiedConvertedIds: nextNotifiedConvertedIds,
    notifiedPromotedIds: nextNotifiedPromotedIds,
    events: nextEvents,
  };

  if (nextPassIndex >= state.passTurnQueue.length) {
    return resolveNightToDawn({
      ...updatedState,
      currentPassTurn: null,
    });
  }

  return {
    ...updatedState,
    currentPassTurn: buildPassNightTurnState(
      updatedState,
      state.passTurnQueue[nextPassIndex]!,
      nextPassIndex,
    ),
  };
}

function applyDeathsWithCascades(
  players: PlayerState[],
  initialKills: Array<{ playerId: string; cause: string }>,
  round: number,
): {
  players: PlayerState[];
  deadIds: string[];
  eventsText: string[];
  killedHunters: string[];
} {
  const killQueue = [...initialKills];
  const deadMap = new Map<string, string>();
  const eventsText: string[] = [];

  while (killQueue.length > 0) {
    const item = killQueue.shift()!;
    if (deadMap.has(item.playerId)) continue;
    const player = getPlayer(players, item.playerId);
    if (!player || !player.alive) continue;

    deadMap.set(item.playerId, item.cause);
    eventsText.push(`${player.name} morreu (${item.cause}).`);

    if (player.isLover && player.loverPartnerId && !deadMap.has(player.loverPartnerId)) {
      const partner = getPlayer(players, player.loverPartnerId);
      if (partner && partner.alive) {
        killQueue.push({
          playerId: partner.id,
          cause: `partiu de coração partido por ${player.name}`,
        });
      }
    }
  }

  const nextPlayers = players.map((p) => {
    const cause = deadMap.get(p.id);
    if (!cause) return p;
    return {
      ...p,
      alive: false,
      eliminatedOnRound: round,
      eliminationCause: cause,
    };
  });

  const deadIds = Array.from(deadMap.keys());
  const killedHunters = deadIds.filter((id) => {
    const p = getPlayer(nextPlayers, id);
    return p?.currentRole === 'cacador';
  });

  return {
    players: nextPlayers,
    deadIds,
    eventsText,
    killedHunters,
  };
}

function promoteApprenticeIfNeeded(players: PlayerState[], round: number, events: RoundEvent[]): PlayerState[] {
  const seerAlive = players.some((p) => p.alive && p.currentRole === 'vidente');
  if (seerAlive) return players;

  const apprentice = players.find((p) => p.alive && p.currentRole === 'vidente_aprendiz');
  if (!apprentice) return players;

  events.push(
    makeEvent(
      round,
      'noite',
      'apprentice_promoted',
      `${apprentice.name} assumiu os poderes da Vidente.`,
      [apprentice.id],
    ),
  );
  return players.map((p) => (p.id === apprentice.id ? { ...p, currentRole: 'vidente' } : p));
}

export function resolveNightToDawn(state: GameState): GameState {
  const { nightChoices, round } = state;
  let nextPlayers = [...state.players];
  let alphaInfectionUsed = state.alphaInfectionUsed;
  const nextEvents = [...state.events];
  const initialKills: Array<{ playerId: string; cause: string }> = [];
  const reportEvents: string[] = [];
  let savedFromAttack = false;
  let elderSurvived = false;
  let convertedToWolf = false;

  // 1. Resolver ataque dos lobos
  if (nightChoices.wolfTargetId) {
    const wolfTarget = getPlayer(nextPlayers, nightChoices.wolfTargetId);
    if (wolfTarget && wolfTarget.alive) {
      const protectedByGuardian = nightChoices.guardianTargetId === wolfTarget.id;
      const healedByWitch = nightChoices.witchHeal === true;

      if (protectedByGuardian || healedByWitch) {
        savedFromAttack = true;
        reportEvents.push(
          protectedByGuardian
            ? 'O Guardião impediu uma tragédia nesta noite.'
            : 'A poção da Bruxa salvou alguém à beira da morte.',
        );
      } else if (wolfTarget.currentRole === 'amaldicoado') {
        convertedToWolf = true;
        nextPlayers = nextPlayers.map((p) =>
          p.id === wolfTarget.id ? { ...p, currentRole: 'lobisomem', wolfInfected: true } : p,
        );
        reportEvents.push('Um uivo diferente ecoou: o Amaldiçoado despertou como Lobisomem!');
        nextEvents.push(
          makeEvent(round, 'noite', 'cursed_turned', `${wolfTarget.name} era o Amaldiçoado e virou Lobisomem.`, [
            wolfTarget.id,
          ]),
        );
      } else if (nightChoices.alphaInfect && !alphaInfectionUsed) {
        convertedToWolf = true;
        alphaInfectionUsed = true;
        nextPlayers = nextPlayers.map((p) =>
          p.id === wolfTarget.id ? { ...p, currentRole: 'lobisomem', wolfInfected: true } : p,
        );
        reportEvents.push('O Lobisomem Alfa infectou uma vítima em segredo.');
        nextEvents.push(
          makeEvent(round, 'noite', 'alpha_infect', `${wolfTarget.name} foi infectado pelo Lobisomem Alfa.`, [
            wolfTarget.id,
          ]),
        );
      } else if (wolfTarget.currentRole === 'anciao' && !wolfTarget.elderShieldUsed) {
        elderSurvived = true;
        nextPlayers = nextPlayers.map((p) =>
          p.id === wolfTarget.id ? { ...p, elderShieldUsed: true } : p,
        );
        reportEvents.push('O Ancião resistiu ao primeiro ataque noturno da alcateia!');
      } else {
        initialKills.push({ playerId: wolfTarget.id, cause: 'atacado pelos lobisomens' });
      }
    }
  }

  // 2. Menininha flagrada
  if (nightChoices.caughtSpyId) {
    initialKills.push({ playerId: nightChoices.caughtSpyId, cause: 'flagrada espiando a alcateia' });
  }

  // 3. Veneno da Bruxa (ignora proteção do Guardião)
  if (nightChoices.witchPoisonTargetId) {
    initialKills.push({ playerId: nightChoices.witchPoisonTargetId, cause: 'envenenado pela Bruxa' });
  }

  // 4. Conversão do Líder de Culto
  if (nightChoices.cultTargetId) {
    nextPlayers = nextPlayers.map((p) =>
      p.id === nightChoices.cultTargetId && p.alive ? { ...p, inCult: true } : p,
    );
  }

  // 5. Aplicar mortes e cascata dos Amantes
  const deathResult = applyDeathsWithCascades(nextPlayers, initialKills, round);
  nextPlayers = deathResult.players;
  nextPlayers = promoteApprenticeIfNeeded(nextPlayers, round, nextEvents);

  const spyCaught = Boolean(nightChoices.caughtSpyId);

  if (deathResult.eventsText.length > 0) {
    reportEvents.push(...deathResult.eventsText);
    for (const line of deathResult.eventsText) {
      nextEvents.push(makeEvent(round, 'dia', 'night_death', line, deathResult.deadIds));
    }
  } else if (!savedFromAttack && !elderSurvived && !convertedToWolf) {
    reportEvents.push('A noite foi silenciosa: ninguém morreu.');
  }

  const dawnReport: DawnReport = {
    round,
    deadPlayerIds: deathResult.deadIds,
    savedFromAttack,
    elderSurvived,
    convertedToWolf,
    spyCaught,
    events: reportEvents,
  };

  const nextState: GameState = {
    ...state,
    players: nextPlayers,
    currentNightStep: null,
    passTurnQueue: [],
    passTurnIndex: 0,
    currentPassTurn: null,
    lastGuardianTargetId: nightChoices.guardianTargetId ?? null,
    alphaInfectionUsed,
    dawnReport,
    events: nextEvents,
  };

  // Se algum Caçador morreu e há outros vivos, ele atira antes de checar fim da partida
  const aliveRemaining = getAlivePlayers(nextState);
  if (deathResult.killedHunters.length > 0 && aliveRemaining.length > 0) {
    return {
      ...nextState,
      phase: 'hunter_revenge',
      pendingHunterIds: deathResult.killedHunters,
      nextPhaseAfterHunter: 'dawn_report',
    };
  }

  const winner = evaluateWinner(nextState);
  if (winner) {
    return {
      ...nextState,
      phase: 'game_over',
      winner,
    };
  }

  return {
    ...nextState,
    phase: 'dawn_report',
  };
}

export function startDebate(state: GameState): GameState {
  if (state.phase !== 'dawn_report') return state;
  return {
    ...state,
    phase: 'day_debate',
  };
}

export function startVoting(state: GameState): GameState {
  if (state.phase !== 'day_debate' && state.phase !== 'dawn_report') return state;
  return {
    ...state,
    phase: 'day_vote',
  };
}

export function submitDayVote(state: GameState, targetPlayerId: string | null): GameState {
  if (state.phase !== 'day_vote') return state;

  if (!targetPlayerId) {
    const nextEvents = [
      ...state.events,
      makeEvent(state.round, 'dia', 'vote_skip', 'A vila decidiu não eliminar ninguém hoje.'),
    ];
    return {
      ...state,
      round: state.round + 1,
      phase: 'night_intro',
      lastLynchedPlayerId: null,
      events: nextEvents,
    };
  }

  const target = getPlayer(state.players, targetPlayerId);
  if (!target || !target.alive) {
    throw new Error('Jogador escolhido para eliminação não está vivo.');
  }

  const nextEvents = [...state.events];
  const deathResult = applyDeathsWithCascades(
    state.players,
    [{ playerId: target.id, cause: 'eliminado na votação da vila' }],
    state.round,
  );

  let nextPlayers = deathResult.players;
  nextPlayers = promoteApprenticeIfNeeded(nextPlayers, state.round, nextEvents);

  for (const line of deathResult.eventsText) {
    nextEvents.push(makeEvent(state.round, 'dia', 'day_lynch', line, deathResult.deadIds));
  }

  const updated: GameState = {
    ...state,
    players: nextPlayers,
    lastLynchedPlayerId: target.id,
    events: nextEvents,
  };

  // Se o Bobo da Corte foi linchado, ele vence imediatamente!
  if (target.currentRole === 'bobo_da_corte') {
    const winner = evaluateWinner(updated);
    return {
      ...updated,
      phase: 'game_over',
      winner,
    };
  }

  // Se o Caçador foi linchado e há sobreviventes, dispara último tiro
  if (deathResult.killedHunters.length > 0 && getAlivePlayers(updated).length > 0) {
    return {
      ...updated,
      phase: 'hunter_revenge',
      pendingHunterIds: deathResult.killedHunters,
      nextPhaseAfterHunter: 'night_intro',
    };
  }

  const winner = evaluateWinner(updated);
  if (winner) {
    return {
      ...updated,
      phase: 'game_over',
      winner,
    };
  }

  return {
    ...updated,
    round: updated.round + 1,
    phase: 'night_intro',
  };
}

export function submitHunterShot(state: GameState, targetPlayerId: string): GameState {
  if (state.phase !== 'hunter_revenge' || state.pendingHunterIds.length === 0) {
    return state;
  }

  const target = getPlayer(state.players, targetPlayerId);
  if (!target || !target.alive) {
    throw new Error('O alvo do Caçador precisa estar vivo.');
  }

  const hunterId = state.pendingHunterIds[0]!;
  const hunter = getPlayer(state.players, hunterId);
  const nextEvents = [...state.events];

  const deathResult = applyDeathsWithCascades(
    state.players,
    [{ playerId: target.id, cause: `abatido pelo último tiro de ${hunter?.name ?? 'Caçador'}` }],
    state.round,
  );

  let nextPlayers = deathResult.players;
  nextPlayers = promoteApprenticeIfNeeded(nextPlayers, state.round, nextEvents);

  for (const line of deathResult.eventsText) {
    nextEvents.push(makeEvent(state.round, 'dia', 'hunter_shot', line, deathResult.deadIds));
  }

  const remainingHunters = [
    ...state.pendingHunterIds.slice(1),
    ...deathResult.killedHunters.filter((id) => id !== hunterId),
  ];

  const updated: GameState = {
    ...state,
    players: nextPlayers,
    pendingHunterIds: remainingHunters,
    events: nextEvents,
    dawnReport: state.dawnReport
      ? {
          ...state.dawnReport,
          deadPlayerIds: Array.from(new Set([...state.dawnReport.deadPlayerIds, ...deathResult.deadIds])),
          events: [...state.dawnReport.events, ...deathResult.eventsText],
        }
      : null,
  };

  if (remainingHunters.length > 0 && getAlivePlayers(updated).length > 0) {
    return updated;
  }

  const winner = evaluateWinner(updated);
  if (winner) {
    return {
      ...updated,
      phase: 'game_over',
      winner,
      pendingHunterIds: [],
      nextPhaseAfterHunter: null,
    };
  }

  const resumePhase = state.nextPhaseAfterHunter ?? 'dawn_report';
  return {
    ...updated,
    phase: resumePhase,
    round: resumePhase === 'night_intro' ? updated.round + 1 : updated.round,
    pendingHunterIds: [],
    nextPhaseAfterHunter: null,
  };
}

/** Reordena a lista de jogadores entre rodadas sem alterar o turno em andamento. */
export function reorderMatchPlayers(state: GameState, orderedPlayerIds: string[]): GameState {
  if (state.phase === 'night_step' || state.phase === 'role_reveal') {
    return state;
  }

  const byId = new Map(state.players.map((p) => [p.id, p]));
  const seen = new Set<string>();
  const reordered: PlayerState[] = [];

  for (const id of orderedPlayerIds) {
    if (seen.has(id)) continue;
    const player = byId.get(id);
    if (!player) continue;
    seen.add(id);
    reordered.push(player);
  }

  for (const player of state.players) {
    if (!seen.has(player.id)) {
      reordered.push(player);
    }
  }

  return {
    ...state,
    players: reordered,
  };
}
