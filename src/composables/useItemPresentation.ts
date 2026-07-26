import { computed, reactive, toValue, type MaybeRefOrGetter } from 'vue';
import { ElementType, ItemType, PathType, type ItemData } from '@/types';
import { useLocalizationService } from '@/services/useLocalizationService';
import {
  getElementColor,
  getRarityBorderColor,
  getRarityForegroundColor,
  rarityToStars,
} from './useRarityColors';
import { formatElement, formatPath } from '@/utils/formatters';

export function useItemPresentation(
  source: MaybeRefOrGetter<ItemData | null>,
) {
  const l10n = useLocalizationService();
  const currentItem = computed(() => toValue(source));

  const rarityStars = computed(() =>
    currentItem.value ? rarityToStars(currentItem.value.Rarity) : '',
  );
  const rarityColor = computed(() =>
    currentItem.value
      ? getRarityForegroundColor(currentItem.value.Rarity)
      : '#e0e0e0',
  );
  const rarityBorderColor = computed(() =>
    currentItem.value
      ? getRarityBorderColor(currentItem.value.Rarity)
      : '#3a3a6e',
  );
  const itemName = computed(() =>
    currentItem.value
      ? l10n.getItemName(currentItem.value.Name)
      : l10n.get('ui.result.default'),
  );
  const itemTypeLabel = computed(() => {
    const item = currentItem.value;
    if (!item) return '';
    return item.Type === ItemType.Avatar
      ? l10n.get('ui.result.type.avatar')
      : l10n.get('ui.result.type.lightcone');
  });
  const pathLabel = computed(() =>
    currentItem.value ? formatPath(currentItem.value.Path, l10n.get) : '',
  );
  const elementLabel = computed(() => {
    const item = currentItem.value;
    return item ? formatElement(item.ElementType, item.Type, l10n.get) : '';
  });
  const elementColor = computed(() => {
    const item = currentItem.value;
    return item?.Type === ItemType.Avatar &&
      item.ElementType !== ElementType.Unknown
      ? getElementColor(item.ElementType)
      : '#c0c0c0';
  });
  const pathIconUrl = computed(() => {
    const path = currentItem.value?.Path;
    return path !== undefined && path !== PathType.Unknown
      ? `/Icons/Path_${PathType[path]}.png`
      : null;
  });
  const elementIconUrl = computed(() => {
    const item = currentItem.value;
    return item?.Type === ItemType.Avatar &&
      item.ElementType !== ElementType.Unknown
      ? `/Icons/Element_${ElementType[item.ElementType]}.png`
      : null;
  });

  return reactive({
    rarityStars,
    rarityColor,
    rarityBorderColor,
    itemName,
    itemTypeLabel,
    pathLabel,
    elementLabel,
    elementColor,
    pathIconUrl,
    elementIconUrl,
  });
}
