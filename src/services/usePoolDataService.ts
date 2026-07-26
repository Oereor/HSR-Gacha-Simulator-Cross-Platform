import type { ItemData, ItemDataDto, EventPoolConfigEntry, EventPoolEntryDto } from '@/types';
import { ItemType, ItemRarity, PathType, ElementType } from '@/types';

type MasterLookup = Map<string, Map<string, ItemData>>;

function masterLookupKey(type: ItemType, rarity: ItemRarity): string {
  return `${type}|${rarity}`;
}

/**
 * Convert the canonical ItemData back to a serializable DTO.
 * Reverse of toItemData(). Used for persisting custom pools.
 */
export function itemDataToDto(item: ItemData): ItemDataDto {
  const dto: ItemDataDto = {
    type: ItemType[item.Type],
    rarity: ItemRarity[item.Rarity],
    name: item.Name,
    path: PathType[item.Path],
  };
  if (item.ElementType !== ElementType.Unknown) {
    dto['element-type'] = ElementType[item.ElementType];
  }
  return dto;
}

/**
 * Map a JSON DTO to the canonical ItemData interface.
 * Mirrors PoolDataService.ToItemData().
 */
export function toItemData(dto: ItemDataDto): ItemData {
  return {
    Type:        parseEnum(ItemType, dto.type),
    Rarity:      parseEnum(ItemRarity, dto.rarity),
    Name:        dto.name ?? '',
    Path:        parseEnum(PathType, dto.path),
    ElementType: !dto['element-type']
                   ? ElementType.Unknown
                   : parseEnum(ElementType, dto['element-type']),
  };
}

/**
 * Parse a string into an enum value, case-insensitive.
 * Returns the enum's default (0) on null/empty/unrecognized input.
 * Mirrors PoolDataService.ParseEnum<T>().
 */
function parseEnum<T extends Record<string, number | string>>(
  enumObj: T,
  value: string | undefined | null,
): T[keyof T] {
  if (!value) return 0 as T[keyof T];
  // Try exact match, then case-insensitive
  for (const key of Object.keys(enumObj)) {
    if (key.toLowerCase() === value.toLowerCase()) {
      return enumObj[key as keyof T] as T[keyof T];
    }
  }
  return 0 as T[keyof T];
}

/**
 * Deserialize a single pool-config JSON file into an ItemData array.
 *
 * @param filePath — path relative to /public, e.g. "/PoolConfigs/OrdinaryGoldPoolConfig.json"
 * @returns List<ItemData> — mirrors PoolDataService.LoadFromFile()
 */
export async function loadFromFile(filePath: string): Promise<ItemData[]> {
  const resp = await fetch(filePath);
  const dtos: ItemDataDto[] = await resp.json();
  return dtos.map(dto => toItemData(dto));
}

/**
 * Build a two-level master lookup from gold + purple master pool files.
 * Key: "type|rarity" → name → full ItemData.
 *
 * Mirrors PoolDataService.BuildMasterLookup().
 */
export function buildMasterLookup(
  allGold: readonly ItemData[],
  allPurple: readonly ItemData[],
): MasterLookup {
  const lookup: MasterLookup = new Map();

  for (const pool of [allGold, allPurple]) {
    for (const item of pool) {
      const key = masterLookupKey(item.Type, item.Rarity);
      let itemsByName = lookup.get(key);
      if (!itemsByName) {
        itemsByName = new Map();
        lookup.set(key, itemsByName);
      }
      itemsByName.set(item.Name, item);
    }
  }

  return lookup;
}

/**
 * Load EventPoolConfigs.json, filter to enabled banners, enrich simplified
 * items with full data from the master lookup.
 *
 * Mirrors PoolDataService.LoadEventPoolConfigs().
 */
export async function loadEventPoolConfigs(
  filePath: string,
  masterLookup: MasterLookup,
): Promise<EventPoolConfigEntry[]> {
  const resp = await fetch(filePath);
  const dtos: EventPoolEntryDto[] = await resp.json();

  const entries: EventPoolConfigEntry[] = [];

  for (const dto of dtos) {
    if (!dto.enabled) continue;

    const items: ItemData[] = [];
    for (const itemDto of dto.items) {
      const type   = parseEnum(ItemType, itemDto.type);
      const rarity = parseEnum(ItemRarity, itemDto.rarity);
      const name   = itemDto.name ?? '';

      const key = masterLookupKey(type, rarity);
      const nameDict = masterLookup.get(key);
      const fullItem = nameDict?.get(name);

      if (fullItem) {
        items.push(fullItem);
      } else {
        // Fallback: item not in master pool — warn, create partial ItemData
        console.warn(
          `[PoolDataService] Item '${name}' (${type}, ${rarity}) from event config not found in master pools.`,
        );
        items.push({
          Type: type, Rarity: rarity, Name: name,
          Path: PathType.Unknown, ElementType: ElementType.Unknown,
        });
      }
    }

    entries.push({
      BannerKey:   dto['banner-key'],
      Items:       items,
    });
  }

  return entries;
}
