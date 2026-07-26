<script setup lang="ts">
import { useGachaStore } from '@/stores/useGachaStore';
import { useLocalizationService } from '@/services/useLocalizationService';

const gacha = useGachaStore();
const l10n = useLocalizationService();

void l10n.loadAsync().then(() => gacha.initialize());
</script>

<template>
  <router-view />
</template>
