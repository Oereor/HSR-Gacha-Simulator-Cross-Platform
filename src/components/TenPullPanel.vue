<script setup lang="ts">
import { computed } from 'vue';
import { useGachaStore } from '@/stores/useGachaStore';
import { useLocalizationService } from '@/services/useLocalizationService';
import TenPullCard from './TenPullCard.vue';

const gacha = useGachaStore();
const l10n = useLocalizationService();

const visible = computed(() => gacha.tenPullResults.length > 0);

function close() {
  gacha.closeTenPullPanel();
}
</script>

<template>
  <div
    v-if="visible"
    class="fixed inset-0 z-50 flex items-center justify-center bg-black/50"
    @click.self="close"
  >
    <div class="bg-card-bg border border-card-border rounded-lg p-6 max-w-[1100px] max-h-[90vh] overflow-y-auto shadow-xl">
      <!-- 5 rows × 2 columns -->
      <div class="grid grid-cols-2 gap-4 mb-4">
        <TenPullCard
          v-for="(item, idx) in gacha.tenPullResults"
          :key="idx"
          :item="item"
        />
      </div>
      <!-- Close button, centered -->
      <div class="flex justify-center">
        <button
          @click="close"
          class="px-4 py-2 bg-btn-primary hover:bg-btn-hover active:bg-btn-active border border-card-border rounded text-text-primary text-sm cursor-pointer transition-colors"
        >
          {{ l10n.get('ui.button.close_panel') }}
        </button>
      </div>
    </div>
  </div>
</template>
