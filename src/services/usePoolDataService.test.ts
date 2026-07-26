import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  buildMasterLookup,
  itemDataToDto,
  loadEventPoolConfigs,
  toItemData,
} from './usePoolDataService';
import {
  ElementType,
  ItemRarity,
  ItemType,
  PathType,
  type ItemData,
} from '@/types';

const fullItem: ItemData = {
  Type: ItemType.Avatar,
  Rarity: ItemRarity.Gold,
  Name: 'Known Item',
  Path: PathType.Harmony,
  ElementType: ElementType.Fire,
};

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('pool data conversion', () => {
  it('parses enums case-insensitively and round-trips canonical data', () => {
    expect(toItemData({
      type: 'avatar',
      rarity: 'gold',
      name: 'Known Item',
      path: 'harmony',
      'element-type': 'fire',
    })).toEqual(fullItem);
    expect(itemDataToDto(fullItem)).toEqual({
      type: 'Avatar',
      rarity: 'Gold',
      name: 'Known Item',
      path: 'Harmony',
      'element-type': 'Fire',
    });
  });

  it('reuses loaded master items when enriching event entries', async () => {
    const lookup = buildMasterLookup([fullItem], []);
    vi.stubGlobal('fetch', vi.fn(async () => ({
      json: async () => [{
        'banner-key': 'test',
        'banner-title': 'Test',
        enabled: true,
        items: [{ type: 'Avatar', rarity: 'Gold', name: 'Known Item' }],
      }],
    })));

    const entries = await loadEventPoolConfigs('/events.json', lookup);

    expect(entries).toEqual([{ BannerKey: 'test', Items: [fullItem] }]);
    expect(entries[0].Items[0]).toBe(fullItem);
  });

  it('keeps the existing partial-item fallback for missing master data', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.stubGlobal('fetch', vi.fn(async () => ({
      json: async () => [{
        'banner-key': 'test',
        'banner-title': 'Test',
        enabled: true,
        items: [{ type: 'LightCone', rarity: 'Purple', name: 'Missing' }],
      }],
    })));

    const entries = await loadEventPoolConfigs(
      '/events.json',
      buildMasterLookup([], []),
    );

    expect(entries[0].Items[0]).toEqual({
      Type: ItemType.LightCone,
      Rarity: ItemRarity.Purple,
      Name: 'Missing',
      Path: PathType.Unknown,
      ElementType: ElementType.Unknown,
    });
    expect(warn).toHaveBeenCalledOnce();
  });
});
