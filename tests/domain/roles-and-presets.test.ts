import { describe, expect, it } from 'vitest';
import {
  ROLE_PRESETS,
  adaptPresetToPlayerCount,
  computeDeckBalance,
  countDeckCards,
} from '../../src/domain/impl/presets';
import { ROLE_IDS, ROLE_LIST } from '../../src/domain/impl/roles';

describe('Catálogo de personagens e presets balanceados', () => {
  it('inclui todos os 18 personagens de referência distribuídos nas 3 facções', () => {
    expect(ROLE_IDS).toHaveLength(18);
    expect(ROLE_LIST.filter((r) => r.faction === 'alcateia')).toHaveLength(4);
    expect(ROLE_LIST.filter((r) => r.faction === 'vila')).toHaveLength(10);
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
});
