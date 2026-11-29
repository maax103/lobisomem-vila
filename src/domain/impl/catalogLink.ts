import type { RoleDeck, RoleId } from '../api/types';
import { getRoleDefinition, isRoleId } from './roles';

export type CatalogScope = 'match' | 'all';

export interface ParsedCatalogRoute {
  open: boolean;
  scope: CatalogScope;
  deck: RoleDeck | null;
}

/**
 * Monta o baralho original da partida usando apenas o papel inicial de cada jogador,
 * evitando vazar conversões ou eliminações ocorridas durante o jogo.
 */
export function deriveDeckFromPlayers(players: ReadonlyArray<{ initialRole: RoleId }>): RoleDeck {
  const deck: RoleDeck = {};
  for (const player of players) {
    deck[player.initialRole] = (deck[player.initialRole] ?? 0) + 1;
  }
  return deck;
}

export function serializeCatalogDeck(deck: RoleDeck): string {
  const entries = Object.entries(deck)
    .filter((entry): entry is [RoleId, number] => {
      const [id, qty] = entry;
      return isRoleId(id) && typeof qty === 'number' && Number.isFinite(qty) && qty >= 1;
    })
    .sort(([a], [b]) => getRoleDefinition(a).wakeOrder - getRoleDefinition(b).wakeOrder);

  return entries.map(([id, qty]) => `${id}:${Math.floor(qty)}`).join(',');
}

export function parseCatalogDeck(rawParam: string | null): RoleDeck | null {
  if (!rawParam) return null;
  const deck: RoleDeck = {};
  let hasEntries = false;

  for (const chunk of rawParam.split(',')) {
    const trimmed = chunk.trim();
    if (!trimmed) continue;
    const [rawId, rawQty] = trimmed.split(':');
    if (!rawId || !isRoleId(rawId)) continue;
    const parsedQty = rawQty ? Number.parseInt(rawQty, 10) : 1;
    const qty = Number.isFinite(parsedQty) && parsedQty >= 1 ? Math.min(20, parsedQty) : 1;
    deck[rawId] = (deck[rawId] ?? 0) + qty;
    hasEntries = true;
  }

  return hasEntries ? deck : null;
}

export function buildCatalogShareUrl(
  baseUrl: string,
  options: { scope: CatalogScope; deck?: RoleDeck | null },
): string {
  const cleanBase = baseUrl.split('#')[0]?.split('?')[0] ?? baseUrl;
  const params = new URLSearchParams();
  const serializedDeck = options.deck ? serializeCatalogDeck(options.deck) : '';

  if (options.scope === 'match' && serializedDeck) {
    params.set('catalogo', 'partida');
    params.set('papeis', serializedDeck);
  } else {
    params.set('catalogo', 'todos');
    if (serializedDeck) {
      params.set('papeis', serializedDeck);
    }
  }

  return `${cleanBase}?${params.toString()}`;
}

export function parseCatalogSearchParams(search: string): ParsedCatalogRoute {
  const normalized = search.startsWith('?') ? search.slice(1) : search;
  const params = new URLSearchParams(normalized);
  const catalogMode = params.get('catalogo');
  const deck = parseCatalogDeck(params.get('papeis'));

  if (!catalogMode) {
    if (deck) {
      return { open: true, scope: 'match', deck };
    }
    return { open: false, scope: 'all', deck: null };
  }

  if (catalogMode === 'partida' && deck) {
    return { open: true, scope: 'match', deck };
  }

  return { open: true, scope: 'all', deck };
}
