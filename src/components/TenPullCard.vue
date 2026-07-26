<script setup lang="ts">
import { useLocalizationService } from '@/services/useLocalizationService';
import { type ItemData } from '@/types';
import { useItemPresentation } from '@/composables/useItemPresentation';

const props = defineProps<{
  item: ItemData;
}>();

const l10n = useLocalizationService();
const display = useItemPresentation(() => props.item);

// ── Image error handler ────────────────────────────────────────
function onImgError(e: Event): void {
  const img = e.target as HTMLImageElement;
  img.style.display = 'none';
}
</script>

<template>
  <div
    class="flex items-center rounded-lg p-3 w-full transition-colors"
    :style="{ border: `2px solid ${display.rarityBorderColor}`, backgroundColor: '#16213e' }"
  >
    <!-- Path icon (left) -->
    <div v-if="display.pathIconUrl" class="shrink-0 mr-2 flex items-center w-9 h-9">
      <img :src="display.pathIconUrl" alt="Path" class="max-w-9 max-h-9 object-contain" @error="onImgError" />
    </div>
    <div v-else class="shrink-0 w-9 h-9 mr-2" />

    <!-- Center text stack -->
    <div class="flex-1 flex flex-col items-center min-w-0">
      <span class="text-base font-bold text-center" :style="{ color: display.rarityColor }">{{ display.rarityStars }}</span>
      <span class="text-base font-bold text-text-primary text-center truncate max-w-full">{{ display.itemName }}</span>
      <div class="flex items-center gap-0.5 text-xs text-text-dim text-center">
        <span>{{ display.itemTypeLabel }}</span>
        <span>{{ l10n.get('ui.result.separator') }}</span>
        <span>{{ display.pathLabel }}</span>
        <span>{{ l10n.get('ui.result.separator') }}</span>
        <span :style="{ color: display.elementColor }">{{ display.elementLabel }}</span>
      </div>
    </div>

    <!-- Element icon (right) -->
    <div v-if="display.elementIconUrl" class="shrink-0 ml-2 flex items-center w-9 h-9">
      <img :src="display.elementIconUrl" alt="Element" class="max-w-9 max-h-9 object-contain" @error="onImgError" />
    </div>
    <div v-else class="shrink-0 w-9 h-9 ml-2" />
  </div>
</template>
