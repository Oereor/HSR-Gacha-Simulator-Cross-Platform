import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { GachaSessionState, GachaSystem } from '@/engine/GachaSystem';
import { useGachaStore } from './useGachaStore';
import { usePityStatsStore } from './usePityStatsStore';
import {
  ElementType,
  GachaType,
  ItemRarity,
  ItemType,
  PathType,
  type CustomPoolConfigDto,
  type ItemData,
} from '@/types';

function item(
  Name: string,
  Rarity: ItemRarity,
  Type = ItemType.LightCone,
): ItemData {
  return {
    Type,
    Rarity,
    Name,
    Path: PathType.Destruction,
    ElementType: ElementType.Unknown,
  };
}

const gold = item('Gold', ItemRarity.Gold);
const purple = item('Purple', ItemRarity.Purple);
const blue = item('Blue', ItemRarity.Blue);

function system(
  goldItem = gold,
  state?: GachaSessionState,
): GachaSystem {
  return new GachaSystem(
    GachaType.Ordinary,
    [goldItem],
    [],
    [purple],
    [],
    [blue],
    state,
  );
}

function memoryStorage(initial: Record<string, string> = {}): Storage {
  const values = new Map(Object.entries(initial));
  return {
    get length() {
      return values.size;
    },
    clear: vi.fn(() => values.clear()),
    getItem: vi.fn((key: string) => values.get(key) ?? null),
    key: vi.fn((index: number) => [...values.keys()][index] ?? null),
    removeItem: vi.fn((key: string) => {
      values.delete(key);
    }),
    setItem: vi.fn((key: string, value: string) => {
      values.set(key, value);
    }),
  };
}

function customPool(
  id: string,
  poolType: 'Avatar' | 'LightCone',
): CustomPoolConfigDto {
  const type = poolType;
  return {
    id,
    poolType,
    goldItem: { type, rarity: 'Gold', name: `${id} Gold` },
    purpleItems: [
      { type, rarity: 'Purple', name: `${id} Purple 1` },
      { type, rarity: 'Purple', name: `${id} Purple 2` },
      { type, rarity: 'Purple', name: `${id} Purple 3` },
    ],
    customTitle: id,
    createdAt: 0,
  };
}

beforeEach(() => {
  vi.stubGlobal('localStorage', memoryStorage());
  setActivePinia(createPinia());
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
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
    expect(pity.goldPity).toBe('10');
    expect(pity.goldItemRecords).toEqual([]);

    gacha.resetCurrentBanner();
    expect(gacha.historyRows).toEqual([]);
    expect(gacha.tenPullResults).toEqual([]);
    expect(pity.total).toBe(0);
    expect(pity.goldPity).toBe('0');
  });

  it.each([
    {
      name: 'one gold',
      batch: [blue, purple, blue, gold, blue, blue, blue, blue, blue, blue],
      expectedBatchIndex: 3,
    },
    {
      name: 'multiple golds',
      batch: [blue, gold, blue, blue, gold, blue, blue, gold, blue, blue],
      expectedBatchIndex: 7,
    },
    {
      name: 'gold as the final result',
      batch: [blue, purple, blue, blue, blue, blue, blue, blue, blue, gold],
      expectedBatchIndex: 9,
    },
  ])('selects the latest gold when closing a batch with $name', ({
    batch,
    expectedBatchIndex,
  }) => {
    const gacha = useGachaStore();
    const currentSystem = system();
    const previousResults = [blue, purple];
    currentSystem.History.push(...previousResults, ...batch);
    gacha.banners.push({
      system: currentSystem,
      bannerKey: 'ordinary',
      displayName: 'Ordinary',
    });
    gacha.tenPullResults.push(...batch);
    gacha.currentResultIndex = currentSystem.History.length - 1;

    gacha.closeTenPullPanel();

    expect(gacha.currentResultIndex).toBe(
      previousResults.length + expectedBatchIndex,
    );
    expect(gacha.selectedHistoryIndex).toBe(-1);
    expect(gacha.tenPullResults).toEqual([]);
  });

  it('keeps the newest result selected when closing a batch without gold', () => {
    const gacha = useGachaStore();
    const currentSystem = system();
    const batch = [blue, purple, blue, blue, blue, blue, blue, blue, blue, blue];
    currentSystem.History.push(...batch);
    gacha.banners.push({
      system: currentSystem,
      bannerKey: 'ordinary',
      displayName: 'Ordinary',
    });
    gacha.tenPullResults.push(...batch);
    gacha.currentResultIndex = currentSystem.History.length - 1;

    gacha.closeTenPullPanel();

    expect(gacha.currentResultIndex).toBe(currentSystem.History.length - 1);
    expect(gacha.selectedHistoryIndex).toBe(-1);
    expect(gacha.tenPullResults).toEqual([]);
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

  it('preserves separate individual and shared sessions across mode changes', () => {
    const gacha = useGachaStore();
    const pity = usePityStatsStore();
    const sharedState = new GachaSessionState();
    const individualA = item('Individual A', ItemRarity.Gold);
    const individualB = item('Individual B', ItemRarity.Gold);
    const sharedA = item('Shared A', ItemRarity.Gold);
    const sharedB = item('Shared B', ItemRarity.Gold);
    gacha.banners.push(
      {
        system: system(individualA),
        sharedSystem: system(sharedA, sharedState),
        bannerKey: 'first',
        displayName: 'First',
      },
      {
        system: system(individualB),
        sharedSystem: system(sharedB, sharedState),
        bannerKey: 'second',
        displayName: 'Second',
      },
    );
    vi.spyOn(Math, 'random').mockReturnValue(0);

    expect(gacha.pityMode).toBe('individual');
    gacha.pull(1);
    expect(gacha.currentSystem?.History).toEqual([individualA]);

    gacha.setPityMode('shared');
    expect(gacha.currentSystem?.History).toEqual([]);
    gacha.pull(1);
    expect(gacha.currentSystem?.History).toEqual([sharedA]);

    gacha.selectBanner(1);
    expect(gacha.currentSystem?.History).toEqual([sharedA]);
    expect(gacha.historyRows.map(row => row.name)).toEqual(['Shared A']);
    expect(pity.goldItemRecords.map(record => record.item.Name)).toEqual(['Shared A']);
    expect(pity.total).toBe(1);

    gacha.setPityMode('individual');
    expect(gacha.currentSystem?.History).toEqual([]);
    gacha.selectBanner(0);
    expect(gacha.currentSystem?.History).toEqual([individualA]);
  });

  it('keeps the two shared event categories isolated', () => {
    const gacha = useGachaStore();
    const avatarState = new GachaSessionState();
    const lightConeState = new GachaSessionState();
    const avatarGold = item('Avatar Gold', ItemRarity.Gold, ItemType.Avatar);
    const lightConeGold = item('Light Cone Gold', ItemRarity.Gold);
    gacha.banners.push(
      {
        system: system(),
        sharedSystem: system(avatarGold, avatarState),
        bannerKey: 'avatar',
        displayName: 'Avatar',
      },
      {
        system: system(),
        sharedSystem: system(lightConeGold, lightConeState),
        bannerKey: 'light-cone',
        displayName: 'Light Cone',
      },
    );
    vi.spyOn(Math, 'random').mockReturnValue(0);

    gacha.setPityMode('shared');
    gacha.pull(1);
    expect(gacha.currentSystem?.History).toEqual([avatarGold]);

    gacha.selectBanner(1);
    expect(gacha.currentSystem?.History).toEqual([]);
    gacha.pull(1);
    expect(gacha.currentSystem?.History).toEqual([lightConeGold]);

    gacha.selectBanner(0);
    expect(gacha.currentSystem?.History).toEqual([avatarGold]);
  });

  it('uses individual state for banners that do not support shared pity', () => {
    const gacha = useGachaStore();
    gacha.banners.push(
      {
        system: system(),
        sharedSystem: system(gold, new GachaSessionState()),
        bannerKey: 'event',
        displayName: 'Event',
      },
      {
        system: system(),
        bannerKey: 'ordinary',
        displayName: 'Ordinary',
      },
    );

    gacha.setPityMode('shared');
    expect(gacha.effectivePityMode).toBe('shared');
    gacha.selectBanner(1);

    expect(gacha.pityMode).toBe('shared');
    expect(gacha.supportsSharedPity).toBe(false);
    expect(gacha.effectivePityMode).toBe('individual');
    expect(gacha.currentSystem).toBe(gacha.banners[1].system);
  });

  it('resets both shared categories without changing individual sessions', () => {
    const gacha = useGachaStore();
    const individualGold = item('Individual Gold', ItemRarity.Gold);
    gacha.isLoaded = true;
    gacha.addCustomBanner(customPool('avatar', 'Avatar'));
    gacha.addCustomBanner(customPool('light-cone', 'LightCone'));
    gacha.banners[0].system.History.push(individualGold);
    gacha.banners[0].sharedSystem?.History.push(
      item('Avatar Gold', ItemRarity.Gold, ItemType.Avatar),
    );
    gacha.banners[1].sharedSystem?.History.push(
      item('LC Gold', ItemRarity.Gold),
    );

    gacha.setPityMode('shared');
    gacha.resetActivePity();

    expect(gacha.banners[0].sharedSystem?.History).toEqual([]);
    expect(gacha.banners[1].sharedSystem?.History).toEqual([]);
    expect(gacha.historyRows).toEqual([]);
    gacha.setPityMode('individual');
    expect(gacha.currentSystem?.History).toEqual([individualGold]);
  });

  it('defaults, persists, restores, and validates the pity-mode preference', () => {
    const storage = localStorage;
    const first = useGachaStore();
    expect(first.pityMode).toBe('individual');

    first.setPityMode('shared');
    expect(storage.setItem).toHaveBeenCalledWith(
      'hsr-gacha-simulator:pityMode',
      'shared',
    );

    setActivePinia(createPinia());
    expect(useGachaStore().pityMode).toBe('shared');

    storage.setItem('hsr-gacha-simulator:pityMode', 'unsupported');
    setActivePinia(createPinia());
    expect(useGachaStore().pityMode).toBe('individual');
  });

  it('binds custom event banners to the matching shared session', () => {
    const gacha = useGachaStore();
    gacha.isLoaded = true;

    gacha.addCustomBanner(customPool('avatar-a', 'Avatar'));
    gacha.addCustomBanner(customPool('avatar-b', 'Avatar'));
    gacha.addCustomBanner(customPool('lc-a', 'LightCone'));

    const avatarAState = gacha.banners[0].sharedSystem?.sessionState;
    const avatarBState = gacha.banners[1].sharedSystem?.sessionState;
    const lightConeState = gacha.banners[2].sharedSystem?.sessionState;
    expect(avatarAState).toBe(avatarBState);
    expect(avatarAState).not.toBe(lightConeState);
  });
});
