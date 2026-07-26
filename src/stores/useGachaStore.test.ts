import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { GachaSystem } from '@/engine/GachaSystem';
import { useGachaStore } from './useGachaStore';
import { usePityStatsStore } from './usePityStatsStore';
import {
  ElementType,
  GachaType,
  ItemRarity,
  ItemType,
  PathType,
  type ItemData,
} from '@/types';

function item(Name: string, Rarity: ItemRarity): ItemData {
  return {
    Type: ItemType.LightCone,
    Rarity,
    Name,
    Path: PathType.Destruction,
    ElementType: ElementType.Unknown,
  };
}

const gold = item('Gold', ItemRarity.Gold);
const purple = item('Purple', ItemRarity.Purple);
const blue = item('Blue', ItemRarity.Blue);

function system(): GachaSystem {
  return new GachaSystem(
    GachaType.Ordinary,
    [gold],
    [],
    [purple],
    [],
    [blue],
  );
}

beforeEach(() => {
  setActivePinia(createPinia());
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('gacha store reactivity', () => {
  it('updates statistics directly from reactive engine state', () => {
    const gacha = useGachaStore();
    const pity = usePityStatsStore();
    gacha.banners.push({
      system: system(),
      bannerKey: 'ordinary',
      displayName: 'Ordinary',
    });
    const random = vi.spyOn(Math, 'random')
      .mockReturnValueOnce(0)
      .mockReturnValueOnce(0);

    expect(pity.total).toBe(0);
    gacha.pull(1);

    expect(random).toHaveBeenCalledTimes(2);
    expect(pity.total).toBe(1);
    expect(pity.goldCount).toBe(1);
    expect(pity.purpleCount).toBe(0);
    expect(pity.blueCount).toBe(0);
    expect(pity.goldPity).toBe('0');
  });

  it('prepends a ten-pull batch in newest-first order and resets it', () => {
    const gacha = useGachaStore();
    const pity = usePityStatsStore();
    gacha.banners.push({
      system: system(),
      bannerKey: 'ordinary',
      displayName: 'Ordinary',
    });
    vi.spyOn(Math, 'random').mockReturnValue(0.999);

    gacha.pull(10);

    expect(gacha.historyRows.map(row => row.index)).toEqual([10, 9, 8, 7, 6, 5, 4, 3, 2, 1]);
    expect(gacha.tenPullResults).toHaveLength(10);
    expect(pity.total).toBe(10);
    expect(pity.purpleCount).toBe(1);
    expect(pity.blueCount).toBe(9);

    gacha.resetCurrentBanner();
    expect(gacha.historyRows).toEqual([]);
    expect(gacha.tenPullResults).toEqual([]);
    expect(pity.total).toBe(0);
  });

  it('keeps history and navigation independent between banners', () => {
    const gacha = useGachaStore();
    gacha.banners.push(
      { system: system(), bannerKey: 'first', displayName: 'First' },
      { system: system(), bannerKey: 'second', displayName: 'Second' },
    );
    vi.spyOn(Math, 'random').mockReturnValue(0);

    gacha.pull(1);
    expect(gacha.currentResultIndex).toBe(0);
    gacha.selectBanner(1);
    expect(gacha.historyRows).toEqual([]);
    expect(gacha.currentResultIndex).toBe(-1);

    gacha.pull(1);
    gacha.selectBanner(0);
    expect(gacha.historyRows.map(row => row.index)).toEqual([1]);
    expect(gacha.currentSystem?.History).toHaveLength(1);
  });
});
