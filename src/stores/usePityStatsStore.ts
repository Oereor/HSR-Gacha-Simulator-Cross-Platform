import { defineStore } from 'pinia';
import { computed } from 'vue';
import { useGachaStore } from './useGachaStore';
import { useLocalizationService } from '@/services/useLocalizationService';
import { ItemRarity } from '@/types';

export const usePityStatsStore = defineStore('pityStats', () => {
  const gacha = useGachaStore();
  const l10n = useLocalizationService();

  const sys = computed(() => gacha.currentSystem);

  const summary = computed(() => {
    const s = sys.value;
    if (!s) {
      return {
        total: 0,
        gold: 0,
        purple: 0,
        blue: 0,
        missedGold: 0,
        rateUpGold: 0,
        lastGoldPullIndex: 0,
      };
    }

    let gold = 0;
    let purple = 0;
    let blue = 0;
    let lastGoldPullIndex = 0;

    for (let index = 0; index < s.History.length; index++) {
      switch (s.History[index].Rarity) {
        case ItemRarity.Gold:
          gold++;
          lastGoldPullIndex = index + 1;
          break;
        case ItemRarity.Purple:
          purple++;
          break;
        case ItemRarity.Blue:
          blue++;
          break;
      }
    }

    let missedGold = 0;
    for (const record of s.goldItemRecordList) {
      if (record.isMissed) missedGold++;
    }

    return {
      total: s.History.length,
      gold,
      purple,
      blue,
      missedGold,
      rateUpGold: s.hasEventItems ? gold - missedGold : 0,
      lastGoldPullIndex,
    };
  });

  // ── Pity: Gold ─────────────────────────────────────────────────
  const goldPity = computed(() => String(sys.value?.nonGoldGachaCount ?? 0));

  const goldGuarantee = computed(() => {
    if (!sys.value) return '';
    return sys.value.isGuaranteed
      ? l10n.get('ui.pity.guaranteed')
      : l10n.get('ui.pity.not_guaranteed');
  });

  /** Gold color (#ffd700) when guaranteed, dim (#c0c0c0) otherwise. */
  const goldGuaranteeColor = computed(() =>
    sys.value?.isGuaranteed ? '#ffd700' : '#c0c0c0'
  );

  // ── Pity: Purple ───────────────────────────────────────────────
  const purplePity = computed(() => String(sys.value?.nonPurpleGachaCount ?? 0));

  const purpleGuarantee = computed(() => {
    if (!sys.value) return '';
    return sys.value.isPurpleGuaranteed
      ? l10n.get('ui.pity.guaranteed')
      : l10n.get('ui.pity.not_guaranteed');
  });

  const purpleGuaranteeColor = computed(() =>
    sys.value?.isPurpleGuaranteed ? '#ffd700' : '#c0c0c0'
  );

  // ── Statistics ─────────────────────────────────────────────────
  const total = computed(() => summary.value.total);
  const goldCount = computed(() => summary.value.gold);
  const purpleCount = computed(() => summary.value.purple);
  const blueCount = computed(() => summary.value.blue);

  const goldRate = computed(() => {
    const t = total.value;
    return t === 0 ? '  (—)' : `  (${(goldCount.value * 100 / t).toFixed(1)}%)`;
  });
  const purpleRate = computed(() => {
    const t = total.value;
    return t === 0 ? '  (—)' : `  (${(purpleCount.value * 100 / t).toFixed(1)}%)`;
  });
  const blueRate = computed(() => {
    const t = total.value;
    return t === 0 ? '  (—)' : `  (${(blueCount.value * 100 / t).toFixed(1)}%)`;
  });

  const totalPullsText = computed(() =>
    l10n.get('ui.stats.total_pulls', total.value)
  );

  const missedGoldStats = computed(() => {
    const s = sys.value;
    if (!s || !s.hasEventItems) return '';
    const gold = summary.value.gold;
    if (gold === 0) return '';
    const missed = summary.value.missedGold;
    const rate = (missed * 100 / gold).toFixed(1);
    return l10n.get('ui.stats.missed', missed, gold, Number(rate));
  });

  const showMissedStats = computed(() => {
    const s = sys.value;
    return s !== null && s.hasEventItems && summary.value.gold > 0;
  });

  // ── Average pull statistics ─────────────────────────────────────
  // Keep these derived from the active session so changing banner type or
  // pity mode cannot leave text from the previously selected session.

  const showAvgGold = computed(() =>
    sys.value !== null && summary.value.gold > 0
  );

  const avgGoldPullText = computed(() => {
    const gold = summary.value.gold;
    if (!sys.value || gold === 0) return '';
    const avg = summary.value.lastGoldPullIndex / gold;
    return l10n.get('ui.stats.avg_gold', avg.toFixed(1));
  });

  const showAvgRateUp = computed(() =>
    sys.value !== null &&
    sys.value.hasEventItems &&
    summary.value.rateUpGold > 0
  );

  const avgRateUpPullText = computed(() => {
    const s = sys.value;
    const rateUpGold = summary.value.rateUpGold;
    if (!s || !s.hasEventItems || rateUpGold === 0) return '';
    const avg = summary.value.lastGoldPullIndex / rateUpGold;
    return l10n.get('ui.stats.avg_rateup', avg.toFixed(1));
  });

  // ── Gold item per-pull statistics ─────────────────────────────
  const goldItemRecords = computed(() =>
    sys.value?.goldItemRecordList ?? []
  );

  return {
    goldPity, goldGuarantee, goldGuaranteeColor,
    purplePity, purpleGuarantee, purpleGuaranteeColor,
    totalPullsText, goldCount, goldRate,
    purpleCount, purpleRate, blueCount, blueRate,
    missedGoldStats, showMissedStats,
    total,
    showAvgGold, avgGoldPullText,
    showAvgRateUp, avgRateUpPullText,
    goldItemRecords,
  };
});
