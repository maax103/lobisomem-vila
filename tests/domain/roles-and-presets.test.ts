import { describe, expect, it } from 'vitest';
import {
  buildCatalogShareUrl,
  deriveDeckFromPlayers,
  parseCatalogDeck,
  parseCatalogSearchParams,
  serializeCatalogDeck,
} from '../../src/domain/impl/catalogLink';
import {
  ROLE_PRESETS,
  adaptPresetToPlayerCount,
  computeDeckBalance,
  countDeckCards,
} from '../../src/domain/impl/presets';
import { ROLE_IDS, ROLE_LIST } from '../../src/domain/impl/roles';

describe('Catálogo de personagens e presets balanceados', () => {
  it('inclui todos os 19 personagens distribuídos nas 3 facções', () => {
    expect(ROLE_IDS).toHaveLength(19);
    expect(ROLE_LIST.filter((r) => r.faction === 'alcateia')).toHaveLength(4);
    expect(ROLE_LIST.filter((r) => r.faction === 'vila')).toHaveLength(11);
    expect(ROLE_LIST.filter((r) => r.faction === 'neutro')).toHaveLength(4);

    for (const role of ROLE_LIST) {
      expect(role.name.length).toBeGreaterThan(2);
      expect(role.shortSummary.length).toBeGreaterThan(10);
      expect(role.maxCount).toBeGreaterThanOrEqual(1);
    }
  });

  it('oferece 3 presets dedicados e equilibrados para exatamente 10 jogadores', () => {
    const tenPresets = ROLE_PRESETS.filter((p) => p.highlightForTen);
    expect(tenPresets.map((p) => p.id)).toEqual([
      'classico_10',
      'intrigas_10',
      'lua_sangue_10',
    ]);

    for (const preset of tenPresets) {
      expect(countDeckCards(preset.roles)).toBe(10);
      const balance = computeDeckBalance(preset.roles);
      expect(balance.totalCards).toBe(10);
      expect(balance.wolfCount).toBeGreaterThanOrEqual(2);
      expect(balance.warnings).toEqual([]);
      expect(balance.verdict).toBe('equilibrado');
    }
  });

  it('adapta qualquer preset para tamanhos entre 5 e 15 jogadores mantendo pelo menos 1 lobo', () => {
    for (const target of [5, 7, 10, 12, 15]) {
      const adapted = adaptPresetToPlayerCount('classico_10', target);
      const balance = computeDeckBalance(adapted);
      expect(balance.totalCards).toBe(target);
      expect(balance.wolfCount).toBeGreaterThanOrEqual(1);
      expect(balance.wolfCount).toBeLessThan(target - balance.wolfCount);
    }
  });

  it('serializa, valida e reconstrói links compartilháveis de catálogo preservando o subpath', () => {
    const derived = deriveDeckFromPlayers([
      { initialRole: 'lobisomem' },
      { initialRole: 'vidente' },
      { initialRole: 'vidente_aura' },
      { initialRole: 'aldeao' },
      { initialRole: 'aldeao' },
    ]);
    expect(derived).toEqual({
      lobisomem: 1,
      vidente: 1,
      vidente_aura: 1,
      aldeao: 2,
    });

    const serialized = serializeCatalogDeck(derived);
    expect(parseCatalogDeck(serialized)).toEqual(derived);
    expect(parseCatalogDeck('invalido:9,vidente_aura:1,aldeao:abc')).toEqual({
      vidente_aura: 1,
      aldeao: 1,
    });

    const matchUrl = buildCatalogShareUrl('https://maax103.github.io/lobisomem-vila/', {
      scope: 'match',
      deck: derived,
    });
    expect(matchUrl.startsWith('https://maax103.github.io/lobisomem-vila/?')).toBe(true);
    const parsedMatch = parseCatalogSearchParams(new URL(matchUrl).search);
    expect(parsedMatch).toEqual({
      open: true,
      scope: 'match',
      deck: derived,
    });

    const allUrl = buildCatalogShareUrl('https://maax103.github.io/lobisomem-vila/', {
      scope: 'all',
      deck: derived,
    });
    const parsedAll = parseCatalogSearchParams(new URL(allUrl).search);
    expect(parsedAll).toEqual({
      open: true,
      scope: 'all',
      deck: derived,
    });
  });
});
