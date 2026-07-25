<script setup lang="ts">
import { computed } from 'vue';
import { useLocalizationService } from '@/services/useLocalizationService';
import { useIconService } from '@/services/useIconService';
import { ItemType, ElementType, PathType, type ItemData } from '@/types';
import { getRarityForegroundColor, getRarityBorderColor, getElementColor, rarityToStars } from '@/composables/useRarityColors';
import { formatPath, formatElement } from '@/utils/formatters';

const props = defineProps<{
  item: ItemData;
}>();

const l10n = useLocalizationService();
const icons = useIconService();
const getLoc = (key: string) => l10n.get(key);

// ── Rarity ─────────────────────────────────────────────────────
const rarityStars = computed(() => rarityToStars(props.item.Rarity));
const rarityColor = computed(() => getRarityForegroundColor(props.item.Rarity));
const rarityBorderColor = computed(() => getRarityBorderColor(props.item.Rarity));

// ── Name ───────────────────────────────────────────────────────
const itemName = computed(() => l10n.getItemName(props.item.Name));

// ── Type ───────────────────────────────────────────────────────
const itemTypeLabel = computed(() =>
  props.item.Type === ItemType.Avatar
    ? l10n.get('ui.result.type.avatar')
    : l10n.get('ui.result.type.lightcone')
);

// ── Path ───────────────────────────────────────────────────────
const pathLabel = computed(() => formatPath(props.item.Path, getLoc));

// ── Element ────────────────────────────────────────────────────
const elementLabel = computed(() => {
  if (props.item.Type === ItemType.LightCone || props.item.ElementType === ElementType.Unknown) return '—';
  return formatElement(props.item.ElementType, props.item.Type, getLoc);
});

const elementColor = computed(() => {
  if (props.item.Type === ItemType.LightCone || props.item.ElementType === ElementType.Unknown) return '#c0c0c0';
  return getElementColor(props.item.ElementType);
});

// ── Icons ──────────────────────────────────────────────────────
const pathIconUrl = computed(() => {
  if (props.item.Path === PathType.Unknown) return null;
  return icons.getUrl(`Path_${PathType[props.item.Path]}.png`);
});

const elementIconUrl = computed(() => {
  if (props.item.Type === ItemType.LightCone || props.item.ElementType === ElementType.Unknown) return null;
  return icons.getUrl(`Element_${ElementType[props.item.ElementType]}.png`);
});

const showPathIcon = computed(() => pathIconUrl.value !== null);
const showElementIcon = computed(() => elementIconUrl.value !== null);

// ── Image error handler ────────────────────────────────────────
function onImgError(e: Event): void {
  const img = e.target as HTMLImageElement;
  img.style.display = 'none';
}
</script>

<template>
  <div
    class="flex items-center rounded-lg p-3 min-w-[220px] max-w-[300px] mx-auto transition-colors"
    :style="{ border: `2px solid ${rarityBorderColor}`, backgroundColor: '#16213e' }"
  >
    <!-- Path icon (left) -->
    <div v-if="showPathIcon" class="shrink-0 mr-2 flex items-center w-9 h-9">
      <img :src="pathIconUrl!" alt="Path" class="max-w-9 max-h-9 object-contain" @error="onImgError" />
    </div>
    <div v-else class="shrink-0 w-9 h-9 mr-2" />

    <!-- Center text stack -->
    <div class="flex-1 flex flex-col items-center min-w-0">
      <span class="text-base font-bold text-center" :style="{ color: rarityColor }">{{ rarityStars }}</span>
      <span class="text-base font-bold text-text-primary text-center truncate max-w-full">{{ itemName }}</span>
      <div class="flex items-center gap-0.5 text-xs text-text-dim text-center">
        <span>{{ itemTypeLabel }}</span>
        <span>{{ l10n.get('ui.result.separator') }}</span>
        <span>{{ pathLabel }}</span>
        <span>{{ l10n.get('ui.result.separator') }}</span>
        <span :style="{ color: elementColor }">{{ elementLabel }}</span>
      </div>
    </div>

    <!-- Element icon (right) -->
    <div v-if="showElementIcon" class="shrink-0 ml-2 flex items-center w-9 h-9">
      <img :src="elementIconUrl!" alt="Element" class="max-w-9 max-h-9 object-contain" @error="onImgError" />
    </div>
    <div v-else class="shrink-0 w-9 h-9 ml-2" />
  </div>
</template>
