import { describe, expect, it } from 'vitest';
import { ref } from 'vue';
import { useItemPresentation } from './useItemPresentation';
import {
  ElementType,
  ItemRarity,
  ItemType,
  PathType,
  type ItemData,
} from '@/types';

describe('item presentation', () => {
  it('derives the shared avatar presentation fields', () => {
    const item = ref<ItemData | null>({
      Type: ItemType.Avatar,
      Rarity: ItemRarity.Gold,
      Name: 'Test Avatar',
      Path: PathType.Harmony,
      ElementType: ElementType.Fire,
    });
    const display = useItemPresentation(item);

    expect(display.rarityStars).toBe('★★★★★');
    expect(display.rarityColor).toBe('#ffd700');
    expect(display.rarityBorderColor).toBe('#ffd700');
    expect(display.itemName).toBe('Test Avatar');
    expect(display.itemTypeLabel).toBe('ui.result.type.avatar');
    expect(display.pathLabel).toBe('path.Harmony');
    expect(display.elementLabel).toBe('element.Fire');
    expect(display.elementColor).toBe('#f25740');
    expect(display.pathIconUrl).toBe('/Icons/Path_Harmony.png');
    expect(display.elementIconUrl).toBe('/Icons/Element_Fire.png');
  });

  it('preserves empty-card defaults', () => {
    const display = useItemPresentation(ref(null));

    expect(display.rarityStars).toBe('');
    expect(display.rarityColor).toBe('#e0e0e0');
    expect(display.rarityBorderColor).toBe('#3a3a6e');
    expect(display.itemName).toBe('ui.result.default');
    expect(display.pathIconUrl).toBeNull();
    expect(display.elementIconUrl).toBeNull();
  });
});
