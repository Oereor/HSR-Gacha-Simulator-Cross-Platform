import { afterEach, describe, expect, it, vi } from 'vitest';
import { GachaSessionState, GachaSystem } from './GachaSystem';
import {
  ElementType,
  GachaType,
  ItemRarity,
  ItemType,
  PathType,
  type ItemData,
} from '@/types';

function item(
  Name: string,
  Rarity: ItemRarity,
  Type = ItemType.Avatar,
): ItemData {
  return {
    Type,
    Rarity,
    Name,
    Path: PathType.Destruction,
    ElementType: Type === ItemType.Avatar
      ? ElementType.Physical
      : ElementType.Unknown,
  };
}

const goldAvatar = item('Gold Avatar', ItemRarity.Gold);
const goldLightCone = item('Gold Light Cone', ItemRarity.Gold, ItemType.LightCone);
const celestialGold = item('Celestial Gold', ItemRarity.Gold);
const eventGold = item('Event Gold', ItemRarity.Gold);
const purpleAvatar = item('Purple Avatar', ItemRarity.Purple);
const purpleLightCone = item('Purple Light Cone', ItemRarity.Purple, ItemType.LightCone);
const eventPurple = item('Event Purple', ItemRarity.Purple);
const blueOne = item('Blue One', ItemRarity.Blue, ItemType.LightCone);
const blueTwo = item('Blue Two', ItemRarity.Blue, ItemType.LightCone);

function createSystem(type: GachaType): GachaSystem {
  const eventGoldItems = type === GachaType.Ordinary ? [] : [eventGold];
  const goldPool = type === GachaType.Ordinary
    ? [goldAvatar, goldLightCone]
    : type === GachaType.EventAvatar
      ? [eventGold, celestialGold]
      : [eventGold, goldLightCone];
  return new GachaSystem(
    type,
    goldPool,
    eventGoldItems,
    [purpleAvatar, purpleLightCone],
    type === GachaType.Ordinary ? [] : [eventPurple],
    [blueOne, blueTwo],
  );
}

function createSharedEventSystem(
  state: GachaSessionState,
  featuredGold: ItemData,
  featuredPurple: ItemData,
): GachaSystem {
  return new GachaSystem(
    GachaType.EventAvatar,
    [featuredGold, celestialGold],
    [featuredGold],
    [purpleAvatar, purpleLightCone],
    [featuredPurple],
    [blueOne, blueTwo],
    state,
  );
}

function mockRandom(values: number[]) {
  let index = 0;
  return vi.spyOn(Math, 'random').mockImplementation(() => {
    if (index >= values.length) {
      throw new Error(`Math.random called more than ${values.length} times`);
    }
    return values[index++];
  });
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('GachaSystem pull behavior', () => {
  it('preserves ordinary gold, purple, and blue selection order', () => {
    const goldSystem = createSystem(GachaType.Ordinary);
    const goldRandom = mockRandom([0, 0.75]);
    expect(goldSystem.pull()).toBe(goldLightCone);
    expect(goldRandom).toHaveBeenCalledTimes(2);
    expect(goldSystem.nonGoldGachaCount).toBe(0);
    expect(goldSystem.nonPurpleGachaCount).toBe(0);
    expect(goldSystem.goldItemRecordList).toEqual([
      { item: goldLightCone, pullsSinceLastGold: 1, isMissed: false },
    ]);
    goldRandom.mockRestore();

    const purpleSystem = createSystem(GachaType.Ordinary);
    const purpleRandom = mockRandom([0.999, 0, 0.75]);
    expect(purpleSystem.pull()).toBe(purpleLightCone);
    expect(purpleRandom).toHaveBeenCalledTimes(3);
    expect(purpleSystem.nonGoldGachaCount).toBe(1);
    expect(purpleSystem.nonPurpleGachaCount).toBe(0);
    purpleRandom.mockRestore();

    const blueSystem = createSystem(GachaType.Ordinary);
    const blueRandom = mockRandom([0.999, 0.999, 0.75]);
    expect(blueSystem.pull()).toBe(blueTwo);
    expect(blueRandom).toHaveBeenCalledTimes(3);
    expect(blueSystem.nonGoldGachaCount).toBe(1);
    expect(blueSystem.nonPurpleGachaCount).toBe(1);
  });

  it('preserves avatar loss and guaranteed-gold random consumption', () => {
    const system = createSystem(GachaType.EventAvatar);
    const random = mockRandom([
      0, 0.999, 0.75,
      0, 0.999, 0,
    ]);

    expect(system.pull()).toBe(celestialGold);
    expect(system.isGuaranteed).toBe(true);
    expect(system.pull()).toBe(eventGold);
    expect(system.isGuaranteed).toBe(false);
    expect(random).toHaveBeenCalledTimes(6);
    expect(system.goldItemRecordList).toEqual([
      { item: celestialGold, pullsSinceLastGold: 1, isMissed: true },
      { item: eventGold, pullsSinceLastGold: 1, isMissed: false },
    ]);
  });

  it('uses the light-cone gold rate and 75% event check', () => {
    const system = createSystem(GachaType.EventLightCone);
    const random = mockRandom([0.007, 0.749, 0]);

    expect(system.pull()).toBe(eventGold);
    expect(random).toHaveBeenCalledTimes(3);
    expect(system.isGuaranteed).toBe(false);
  });

  it('preserves purple loss and guarantee behavior', () => {
    const system = createSystem(GachaType.EventAvatar);
    const random = mockRandom([
      0.999, 0, 0.999, 0.75,
      0.999, 0, 0.999, 0,
    ]);

    expect(system.pull()).toBe(purpleLightCone);
    expect(system.isPurpleGuaranteed).toBe(true);
    expect(system.pull()).toBe(eventPurple);
    expect(system.isPurpleGuaranteed).toBe(false);
    expect(random).toHaveBeenCalledTimes(8);
  });
});

describe('GachaSystem pity and history behavior', () => {
  it('starts avatar soft pity only after 73 failures', () => {
    const system = createSystem(GachaType.EventAvatar);
    const values = Array.from({ length: 74 }, () => [0.999, 0, 0, 0]).flat();
    values.push(0.1, 0.999, 0);
    const random = mockRandom(values);

    for (let i = 0; i < 74; i++) {
      expect(system.pull().Rarity).toBe(ItemRarity.Purple);
    }
    expect(system.pull()).toBe(eventGold);
    expect(random).toHaveBeenCalledTimes(values.length);
    expect(system.goldItemRecordList[0].pullsSinceLastGold).toBe(75);
  });

  it('starts light-cone soft pity only after 65 failures', () => {
    const system = createSystem(GachaType.EventLightCone);
    const values = Array.from({ length: 66 }, () => [0.999, 0, 0, 0]).flat();
    values.push(0.14, 0.999, 0);
    const random = mockRandom(values);

    for (let i = 0; i < 66; i++) {
      expect(system.pull().Rarity).toBe(ItemRarity.Purple);
    }
    expect(system.pull()).toBe(eventGold);
    expect(random).toHaveBeenCalledTimes(values.length);
    expect(system.goldItemRecordList[0].pullsSinceLastGold).toBe(67);
  });

  it('guarantees a purple-or-better result in ten pulls via hard pity', () => {
    const system = createSystem(GachaType.Ordinary);
    const random = mockRandom(Array(30).fill(0.999));

    const results = system.pull10();

    expect(results).toHaveLength(10);
    expect(results.slice(0, 9)).toEqual(Array(9).fill(blueTwo));
    expect(results[9]).toBe(purpleLightCone);
    expect(system.History).toEqual(results);
    expect(system.nonGoldGachaCount).toBe(10);
    expect(system.nonPurpleGachaCount).toBe(0);
    expect(random).toHaveBeenCalledTimes(30);
  });

  it('resets history, records, counters, and guarantees without changing pools', () => {
    const system = createSystem(GachaType.EventAvatar);
    const firstRandom = mockRandom([0, 0.999, 0.75]);
    expect(system.pull()).toBe(celestialGold);
    firstRandom.mockRestore();

    system.reset();

    expect(system.History).toEqual([]);
    expect(system.goldItemRecordList).toEqual([]);
    expect(system.nonGoldGachaCount).toBe(0);
    expect(system.nonPurpleGachaCount).toBe(0);
    expect(system.isGuaranteed).toBe(false);
    expect(system.isPurpleGuaranteed).toBe(false);

    const secondRandom = mockRandom([0, 0, 0]);
    expect(system.pull()).toBe(eventGold);
    expect(secondRandom).toHaveBeenCalledTimes(3);
  });
});

describe('GachaSystem shared session behavior', () => {
  it('keeps Light Cone records separate from a shared Seele-to-Castorice Avatar sequence', () => {
    const avatarState = new GachaSessionState();
    const lightConeState = new GachaSessionState();
    const makeFarewells = item(
      'Make Farewells More Beautiful',
      ItemRarity.Gold,
      ItemType.LightCone,
    );
    const standardLightCone = item(
      'Standard Light Cone',
      ItemRarity.Gold,
      ItemType.LightCone,
    );
    const seele = item('Seele', ItemRarity.Gold);
    const castorice = item('Castorice', ItemRarity.Gold);
    const lightConeSystem = new GachaSystem(
      GachaType.EventLightCone,
      [makeFarewells, standardLightCone],
      [makeFarewells],
      [purpleAvatar, purpleLightCone],
      [eventPurple],
      [blueOne, blueTwo],
      lightConeState,
    );
    const castoriceSystem = new GachaSystem(
      GachaType.EventAvatar,
      [castorice, seele],
      [castorice],
      [purpleAvatar, purpleLightCone],
      [eventPurple],
      [blueOne, blueTwo],
      avatarState,
    );
    const random = mockRandom([
      0, 0, 0,
      0, 0.999, 0.75,
      0, 0.999, 0,
    ]);

    expect(lightConeSystem.pull()).toBe(makeFarewells);
    expect(castoriceSystem.pull()).toBe(seele);
    expect(castoriceSystem.isGuaranteed).toBe(true);
    expect(castoriceSystem.pull()).toBe(castorice);

    expect(lightConeSystem.goldItemRecordList.map(record => record.item)).toEqual([
      makeFarewells,
    ]);
    expect(castoriceSystem.goldItemRecordList.map(record => record.item)).toEqual([
      seele,
      castorice,
    ]);
    expect(castoriceSystem.goldItemRecordList.map(record => record.isMissed)).toEqual([
      true,
      false,
    ]);
    expect(random).toHaveBeenCalledTimes(9);
  });

  it('carries gold pity, guarantee, records, and history between banners', () => {
    const state = new GachaSessionState();
    const featuredA = item('Featured A', ItemRarity.Gold);
    const featuredB = item('Featured B', ItemRarity.Gold);
    const systemA = createSharedEventSystem(state, featuredA, eventPurple);
    const systemB = createSharedEventSystem(state, featuredB, eventPurple);
    const random = mockRandom([
      0, 0.999, 0.75,
      0, 0.999, 0,
    ]);

    expect(systemA.pull()).toBe(celestialGold);
    expect(systemB.isGuaranteed).toBe(true);
    expect(systemB.pull()).toBe(featuredB);

    expect(systemA.History).toEqual([celestialGold, featuredB]);
    expect(systemB.History).toBe(systemA.History);
    expect(systemA.goldItemRecordList).toEqual([
      { item: celestialGold, pullsSinceLastGold: 1, isMissed: true },
      { item: featuredB, pullsSinceLastGold: 1, isMissed: false },
    ]);
    expect(systemA.isGuaranteed).toBe(false);
    expect(random).toHaveBeenCalledTimes(6);
  });

  it('carries purple pity and guarantee between banners', () => {
    const state = new GachaSessionState();
    const featuredPurpleA = item('Featured Purple A', ItemRarity.Purple);
    const featuredPurpleB = item('Featured Purple B', ItemRarity.Purple);
    const systemA = createSharedEventSystem(state, eventGold, featuredPurpleA);
    const systemB = createSharedEventSystem(state, eventGold, featuredPurpleB);
    const random = mockRandom([
      0.999, 0, 0.999, 0.75,
      0.999, 0, 0.999, 0,
    ]);

    expect(systemA.pull()).toBe(purpleLightCone);
    expect(systemB.nonGoldGachaCount).toBe(1);
    expect(systemB.isPurpleGuaranteed).toBe(true);
    expect(systemB.pull()).toBe(featuredPurpleB);

    expect(systemA.History).toEqual([purpleLightCone, featuredPurpleB]);
    expect(systemA.nonGoldGachaCount).toBe(2);
    expect(systemA.nonPurpleGachaCount).toBe(0);
    expect(systemA.isPurpleGuaranteed).toBe(false);
    expect(random).toHaveBeenCalledTimes(8);
  });
});
