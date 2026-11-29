import type {
  BalanceVerdict,
  DeckBalanceSummary,
  PresetId,
  RoleDeck,
  RoleId,
  RolePreset,
} from '../api/types';
import { ROLE_DEFINITIONS, ROLE_IDS, isPackWolfRole } from './roles';

export const ROLE_PRESETS: RolePreset[] = [
  {
    id: 'classico_10',
    name: 'Clássico 10 Jogadores',
    subtitle: 'Equilibrado e direto para a roda',
    targetPlayers: 10,
    minPlayers: 8,
    maxPlayers: 12,
    difficulty: 'iniciante',
    highlightForTen: true,
    roles: {
      lobisomem: 3,
      vidente: 1,
      guardiao: 1,
      bruxa: 1,
      cacador: 1,
      prefeito: 1,
      aldeao: 2,
    },
    description:
      'Set ideal para grupos de 10 amigos: 3 lobos contra proteção do Guardião, poções da Bruxa, visão da Vidente, tiro do Caçador e voto duplo do Prefeito.',
  },
  {
    id: 'intrigas_10',
    name: 'Intrigas & Blefe (10)',
    subtitle: 'Clima Among Us com Bobo da Corte e Lacaio',
    targetPlayers: 10,
    minPlayers: 8,
    maxPlayers: 12,
    difficulty: 'intermediario',
    highlightForTen: true,
    roles: {
      lobisomem: 2,
      lacaio: 1,
      vidente: 1,
      guardiao: 1,
      bruxa: 1,
      cacador: 1,
      bobo_da_corte: 1,
      aldeao: 2,
    },
    description:
      'Muita desconfiança na mesa: Lacaio ajuda os lobos sem aparecer na Vidente, Bruxa controla a noite e o Bobo da Corte tenta ser votado.',
  },
  {
    id: 'lua_sangue_10',
    name: 'Lua de Sangue (10)',
    subtitle: 'Conversões, Maçons e reviravoltas',
    targetPlayers: 10,
    minPlayers: 9,
    maxPlayers: 14,
    difficulty: 'avancado',
    highlightForTen: true,
    roles: {
      lobisomem_alfa: 1,
      lobisomem: 1,
      amaldicoado: 1,
      vidente: 1,
      vidente_aprendiz: 1,
      guardiao: 1,
      anciao: 1,
      macom: 2,
      aldeao: 1,
    },
    description:
      'Para turmas experientes: Alfa pode infectar 1 alvo, Amaldiçoado pode virar lobo, Ancião resiste a 1 ataque e Vidente tem sucessor.',
  },
  {
    id: 'compacto_7',
    name: 'Roda Compacta',
    subtitle: 'Partidas rápidas para 5 a 8 pessoas',
    targetPlayers: 7,
    minPlayers: 5,
    maxPlayers: 8,
    difficulty: 'iniciante',
    highlightForTen: false,
    roles: {
      lobisomem: 2,
      vidente: 1,
      guardiao: 1,
      cacador: 1,
      aldeao: 2,
    },
    description: 'Enxuto para noites ágeis quando a roda ainda está chegando.',
  },
  {
    id: 'vila_grande_12',
    name: 'Vila Grande (12+)',
    subtitle: 'Caos completo com Culto e Aprendiz',
    targetPlayers: 12,
    minPlayers: 11,
    maxPlayers: 18,
    difficulty: 'avancado',
    highlightForTen: false,
    roles: {
      lobisomem_alfa: 1,
      lobisomem: 1,
      lacaio: 1,
      vidente: 1,
      vidente_aprendiz: 1,
      guardiao: 1,
      bruxa: 1,
      cacador: 1,
      prefeito: 1,
      cupido: 1,
      lider_culto: 1,
      aldeao: 1,
    },
    description: 'Para mesas grandes com múltiplas facções, conversões e disputas longas.',
  },
  {
    id: 'personalizado',
    name: 'Personalizado',
    subtitle: 'Monte sua própria combinação',
    targetPlayers: 10,
    minPlayers: 4,
    maxPlayers: 20,
    difficulty: 'intermediario',
    highlightForTen: false,
    roles: {
      lobisomem: 2,
      vidente: 1,
      guardiao: 1,
      aldeao: 6,
    },
    description: 'Ajuste cada um dos 19 papéis livremente acompanhando o medidor de equilíbrio.',
  },
];

export function getPresetById(presetId: PresetId): RolePreset {
  return ROLE_PRESETS.find((preset) => preset.id === presetId) ?? ROLE_PRESETS[0]!;
}

export function countDeckCards(deck: RoleDeck): number {
  let total = 0;
  for (const roleId of ROLE_IDS) {
    total += Math.max(0, Math.floor(deck[roleId] ?? 0));
  }
  return total;
}

export function computeDeckBalance(deck: RoleDeck): DeckBalanceSummary {
  let totalCards = 0;
  let wolfCount = 0;
  let villageCount = 0;
  let neutralCount = 0;
  let balanceScore = 0;

  for (const roleId of ROLE_IDS) {
    const qty = Math.max(0, Math.floor(deck[roleId] ?? 0));
    if (qty === 0) continue;

    const def = ROLE_DEFINITIONS[roleId];
    totalCards += qty;
    balanceScore += qty * def.balanceWeight;

    if (def.faction === 'alcateia') {
      if (isPackWolfRole(roleId)) {
        wolfCount += qty;
      } else {
        // Lacaio joga pela alcateia, mas não mata diretamente à noite
        villageCount += 0;
      }
    } else if (def.faction === 'vila') {
      villageCount += qty;
    } else {
      neutralCount += qty;
    }
  }

  const warnings: string[] = [];
  if (totalCards < 4) {
    warnings.push('São necessários pelo menos 4 jogadores para iniciar.');
  }
  if (wolfCount === 0) {
    warnings.push('Adicione pelo menos 1 Lobisomem para que a noite tenha ataques.');
  }
  if (wolfCount >= totalCards - wolfCount && totalCards >= 4) {
    warnings.push('Há lobos demais: a alcateia venceria logo no início.');
  }
  if ((deck.macom ?? 0) === 1) {
    warnings.push('Com apenas 1 Maçom, ele acordará sozinho sem parceiro para confiar.');
  }
  if ((deck.vidente_aprendiz ?? 0) > 0 && (deck.vidente ?? 0) === 0) {
    warnings.push('Vidente Aprendiz sem Vidente original começa sem mentor.');
  }

  let verdict: BalanceVerdict = 'equilibrado';
  if (balanceScore >= 5) {
    verdict = 'vila_forte';
  } else if (balanceScore <= -5) {
    verdict = 'lobos_fortes';
  }

  return {
    totalCards,
    wolfCount,
    villageCount,
    neutralCount,
    balanceScore,
    verdict,
    warnings,
  };
}

export function adaptPresetToPlayerCount(presetId: PresetId, playerCount: number): RoleDeck {
  const safeCount = Math.max(4, Math.floor(playerCount));
  const preset = getPresetById(presetId);
  const deck: RoleDeck = { ...preset.roles };

  // Garante teto saudável de lobisomens para mesas menores (ex.: 5 pessoas -> máx 1 lobo)
  const maxWolvesAllowed = Math.max(1, Math.floor(safeCount / 3));
  let packWolves =
    (deck.lobisomem ?? 0) + (deck.lobisomem_alfa ?? 0) + (deck.lobisomem_solitario ?? 0);
  const wolfTrimOrder: RoleId[] = ['lobisomem', 'lobisomem_solitario', 'lobisomem_alfa'];
  for (const wolfRole of wolfTrimOrder) {
    while (packWolves > maxWolvesAllowed && (deck[wolfRole] ?? 0) > 0) {
      const nextQty = (deck[wolfRole] ?? 0) - 1;
      if (nextQty <= 0) {
        delete deck[wolfRole];
      } else {
        deck[wolfRole] = nextQty;
      }
      packWolves -= 1;
    }
  }

  const currentTotal = countDeckCards(deck);
  if (currentTotal === safeCount) {
    return deck;
  }

  if (currentTotal < safeCount) {
    const diff = safeCount - currentTotal;
    deck.aldeao = (deck.aldeao ?? 0) + diff;
    if (safeCount >= 12 && packWolves < 3 && (deck.aldeao ?? 0) >= 2) {
      deck.lobisomem = (deck.lobisomem ?? 0) + 1;
      deck.aldeao = (deck.aldeao ?? 1) - 1;
    }
    return deck;
  }

  // Reduz papéis excedentes preservando ao menos 1 lobo e a identidade do preset
  let excess = currentTotal - safeCount;
  const trimOrder: RoleId[] = [
    'aldeao',
    'macom',
    'prefeito',
    'menininha',
    'anciao',
    'vidente_aprendiz',
    'vidente_aura',
    'lider_culto',
    'bobo_da_corte',
    'cupido',
    'amaldicoado',
    'lacaio',
    'cacador',
    'bruxa',
    'guardiao',
    'vidente',
    'lobisomem_solitario',
    'lobisomem',
  ];

  for (const roleId of trimOrder) {
    if (excess <= 0) break;
    const qty = deck[roleId] ?? 0;
    if (qty <= 0) continue;

    // Mantém ao menos 1 lobo vivo no baralho
    const currentWolves =
      (deck.lobisomem ?? 0) + (deck.lobisomem_alfa ?? 0) + (deck.lobisomem_solitario ?? 0);
    const minKeep = isPackWolfRole(roleId) && currentWolves <= 1 ? 1 : 0;
    const removable = Math.max(0, qty - minKeep);
    const take = Math.min(removable, excess);
    if (take > 0) {
      const next = qty - take;
      if (next === 0) {
        delete deck[roleId];
      } else {
        deck[roleId] = next;
      }
      excess -= take;
    }
  }

  return deck;
}
