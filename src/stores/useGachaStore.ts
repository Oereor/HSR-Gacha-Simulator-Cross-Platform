import { defineStore } from 'pinia';
import { ref, computed, reactive } from 'vue';
import { GachaSessionState, GachaSystem } from '@/engine/GachaSystem';
import {
  GachaType,
  ItemType,
  ItemRarity,
  ElementType,
  type ItemData,
  type CustomPoolConfigDto,
  type PityMode,
} from '@/types';
import { loadFromFile, buildMasterLookup, loadEventPoolConfigs, toItemData } from '@/services/usePoolDataService';
import { useLocalizationService } from '@/services/useLocalizationService';
import { rarityToStars as rarityToStarsFn } from '@/composables/useRarityColors';
import { formatPath as formatPathFn, formatElement as formatElementFn } from '@/utils/formatters';

const l10n = useLocalizationService();

/**
 * Shape of a banner option displayed in the banner strip.
 * Replaces BannerViewModel.
 */
export interface BannerDescriptor {
  /** The independent GachaSystem instance backing this banner. */
  system: GachaSystem;
  /** Event-only system backed by the shared state for this banner type. */
  sharedSystem?: GachaSystem;
  /** Stable key for localization, e.g. "cyrene_avatar". */
  bannerKey: string;
  /** Localized display name (reactive). */
  displayName: string;
  /** True if this banner was created by the user (not built-in). */
  isCustom?: boolean;
  /** The custom pool config ID (only set when isCustom is true). */
  customPoolId?: string;
}

/**
 * Shape of a history row displayed in the table.
 * Replaces HistoryItemDisplay.
 */
export interface HistoryRow {
  index: number;
  name: string;
  rarityStars: string;
  rarity: ItemRarity;
  typeLabel: string;
  pathLabel: string;
  elementType: ElementType;
  elementLabel: string;
}

export const useGachaStore = defineStore('gacha', () => {
  let standardGoldLightCones: readonly ItemData[] = [];
  let celestialGoldItems: readonly ItemData[] = [];
  let standardPurpleItems: readonly ItemData[] = [];
  let standardBlueItems: readonly ItemData[] = [];

  // ── Pity mode ──────────────────────────────────────────────────
  const PITY_MODE_STORAGE_KEY = 'hsr-gacha-simulator:pityMode';

  function loadPityMode(): PityMode {
    try {
      const saved = localStorage.getItem(PITY_MODE_STORAGE_KEY);
      if (saved === 'individual' || saved === 'shared') return saved;
    } catch { /* best-effort */ }
    return 'individual';
  }

  const pityMode = ref<PityMode>(loadPityMode());
  const sharedAvatarState = reactive(new GachaSessionState());
  const sharedLightConeState = reactive(new GachaSessionState());

  // ── Banners ────────────────────────────────────────────────────
  /** All banner descriptors (ordinary, all-gold, event banners). */
  const banners = ref<BannerDescriptor[]>([]);
  /** Index into banners[] of the currently selected banner. */
  const selectedBannerIndex = ref(0);
  /** Whether initial banner loading is complete. */
  const isLoaded = ref(false);
  /** Whether initial load failed. */
  const loadError = ref<string | null>(null);

  // ── Derived ────────────────────────────────────────────────────
  const selectedBanner = computed(() =>
    banners.value[selectedBannerIndex.value] ?? null
  );
  const supportsSharedPity = computed(() =>
    selectedBanner.value?.sharedSystem !== undefined
  );
  const effectivePityMode = computed<PityMode>(() =>
    pityMode.value === 'shared' && supportsSharedPity.value
      ? 'shared'
      : 'individual'
  );
  const currentSystem = computed(() =>
    effectivePityMode.value === 'shared'
      ? selectedBanner.value?.sharedSystem ?? null
      : selectedBanner.value?.system ?? null
  );
  // ── History ────────────────────────────────────────────────────
  /** Rows displayed in the history table (newest first). */
  const historyRows = ref<HistoryRow[]>([]);
  /**
   * Index into currentSystem.History that the result card is displaying.
   * -1 means "no result selected" (cleared state).
   */
  const currentResultIndex = ref(-1);
  /** Tracks which history row was last clicked. -1 = none. Drives table highlight only. */
  const selectedHistoryIndex = ref(-1);

  // ── Status ─────────────────────────────────────────────────────
  const statusText = ref('');

  /** Snapshot of the last 10-pull results. Empty array = panel hidden. */
  const tenPullResults = ref<ItemData[]>([]);

  /** Whether the 10-pull results panel is enabled. Persisted to localStorage. */
  const TOGGLE_STORAGE_KEY = 'hsr-gacha-simulator:tenPullPanelEnabled';

  function loadTenPullPanelEnabled(): boolean {
    try {
      const saved = localStorage.getItem(TOGGLE_STORAGE_KEY);
      if (saved !== null) return saved === 'true';
    } catch { /* best-effort */ }
    return true; // default: enabled
  }

  const tenPullPanelEnabled = ref<boolean>(loadTenPullPanelEnabled());

  // ═══════════════════════════════════════════════════════════════
  //  Initialization (replaces MainViewModel.InitializeSystems)
  // ═══════════════════════════════════════════════════════════════

  async function initialize(): Promise<void> {
    try {
      const POOL_DIR = '/PoolConfigs';

      // Load shared pools
      const [ordinaryGold, ordinaryPurple, celestialGold, blue, allGold] =
        await Promise.all([
          loadFromFile(`${POOL_DIR}/OrdinaryGoldPoolConfig.json`),
          loadFromFile(`${POOL_DIR}/OrdinaryPurplePoolConfig.json`),
          loadFromFile(`${POOL_DIR}/CelestialGoldPoolConfig.json`),
          loadFromFile(`${POOL_DIR}/BluePoolConfig.json`),
          loadFromFile(`${POOL_DIR}/AllGoldPoolConfig.json`),
        ]);

      const goldAvatars      = ordinaryGold.filter(i => i.Type === ItemType.Avatar);
      const goldLightCones   = ordinaryGold.filter(i => i.Type === ItemType.LightCone);
      const purpleAvatars    = ordinaryPurple.filter(i => i.Type === ItemType.Avatar);
      const purpleLightCones = ordinaryPurple.filter(i => i.Type === ItemType.LightCone);
      const blueItems        = blue.filter(i => i.Rarity === ItemRarity.Blue);
      const allGoldAvatars   = allGold.filter(i => i.Type === ItemType.Avatar);
      const allGoldLightCones = allGold.filter(i => i.Type === ItemType.LightCone);

      const ordinaryGoldItems = [...goldAvatars, ...goldLightCones];
      const allGoldItems = [...allGoldAvatars, ...allGoldLightCones];
      standardGoldLightCones = goldLightCones;
      celestialGoldItems = celestialGold;
      standardPurpleItems = [...purpleAvatars, ...purpleLightCones];
      standardBlueItems = blueItems;

      function createSystem(
        type: GachaType,
        goldPool: readonly ItemData[],
        eventGold: ItemData[],
        eventPurple: ItemData[],
        state?: GachaSessionState,
      ): GachaSystem {
        return new GachaSystem(
          type,
          goldPool,
          eventGold,
          standardPurpleItems,
          eventPurple,
          standardBlueItems,
          state,
        );
      }

      const result: BannerDescriptor[] = [];

      // Ordinary banner
      const ordSys = createSystem(GachaType.Ordinary, ordinaryGoldItems, [], []);
      result.push({
        system: ordSys, bannerKey: 'ordinary',
        displayName: l10n.get('ui.banner.ordinary'),
      });

      // All Gold banner
      const agSys = createSystem(GachaType.Ordinary, allGoldItems, [], []);
      result.push({
        system: agSys, bannerKey: 'all_gold',
        displayName: l10n.get('ui.banner.all_gold'),
      });

      // Event banners
      const masterLookup = buildMasterLookup(allGold, ordinaryPurple);
      const eventConfigs = await loadEventPoolConfigs(
        `${POOL_DIR}/EventPoolConfigs.json`,
        masterLookup,
      );

      for (const config of eventConfigs) {
        const goldItems = config.Items.filter(i => i.Rarity === ItemRarity.Gold);
        if (goldItems.length === 0) continue;

        const gachaType = goldItems.some(i => i.Type === ItemType.Avatar)
          ? GachaType.EventAvatar
          : GachaType.EventLightCone;

        const eventGold   = goldItems;
        const eventPurple = config.Items.filter(i => i.Rarity === ItemRarity.Purple);
        const goldPool = gachaType === GachaType.EventAvatar
          ? [...eventGold, ...celestialGold]
          : [...eventGold, ...goldLightCones];

        result.push({
          system: createSystem(gachaType, goldPool, eventGold, eventPurple),
          sharedSystem: createSystem(
            gachaType,
            goldPool,
            eventGold,
            eventPurple,
            gachaType === GachaType.EventAvatar
              ? sharedAvatarState
              : sharedLightConeState,
          ),
          bannerKey: config.BannerKey,
          displayName: l10n.get(`ui.banner.${config.BannerKey}`),
        });
      }

      banners.value = result;
      isLoaded.value = true;
      statusText.value = l10n.get('ui.status.ready');
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      loadError.value = message;
      statusText.value = l10n.get('ui.status.init_failed');
    }
  }

  // ═══════════════════════════════════════════════════════════════
  //  Banner switching
  // ═══════════════════════════════════════════════════════════════

  function setPityMode(mode: PityMode): void {
    if (mode !== 'individual' && mode !== 'shared') return;
    if (pityMode.value === mode) return;

    pityMode.value = mode;
    try {
      localStorage.setItem(PITY_MODE_STORAGE_KEY, mode);
    } catch { /* best-effort */ }

    tenPullResults.value = [];
    currentResultIndex.value = -1;
    selectedHistoryIndex.value = -1;
    reloadAllHistory();
    statusText.value = l10n.get('ui.status.ready');
  }

  function selectBanner(index: number): void {
    if (index < 0 || index >= banners.value.length) return;
    tenPullResults.value = [];
    selectedBannerIndex.value = index;
    currentResultIndex.value = -1;
    selectedHistoryIndex.value = -1;
    reloadAllHistory();
    statusText.value = l10n.get('ui.status.ready');
  }

  // ═══════════════════════════════════════════════════════════════
  //  Pull actions (replace MainViewModel.Pull)
  // ═══════════════════════════════════════════════════════════════

  function pull(count: 1 | 10): void {
    const sys = currentSystem.value;
    if (!sys) return;

    if (count === 1) {
      sys.pull();
      tenPullResults.value = [];  // dismiss panel if open
    } else {
      const results = sys.pull10();
      if (tenPullPanelEnabled.value) {
        tenPullResults.value = results;
      } else {
        tenPullResults.value = [];
      }
    }

    currentResultIndex.value = sys.History.length - 1;
    selectedHistoryIndex.value = -1;
    afterPull(count);
  }

  /** Called after every pull. Replaces MainViewModel.AfterPull. */
  function afterPull(count: number): void {
    const sys = currentSystem.value;
    if (!sys) return;

    const history = sys.History;
    const newRows: HistoryRow[] = [];
    for (let i = history.length - 1; i >= history.length - count; i--) {
      newRows.push(itemToHistoryRow(history[i], i + 1));
    }
    historyRows.value.unshift(...newRows);

    statusText.value = l10n.get('ui.status.ready');
  }

  // ═══════════════════════════════════════════════════════════════
  //  Reset
  // ═══════════════════════════════════════════════════════════════

  function resetActivePity(): void {
    const sys = currentSystem.value;
    if (!sys) return;

    if (effectivePityMode.value === 'shared') {
      sharedAvatarState.reset();
      sharedLightConeState.reset();
      statusText.value = l10n.get('ui.status.shared_pity_reset');
    } else {
      sys.reset();
      const bannerName = selectedBanner.value?.displayName
        ?? l10n.get('ui.banner.ordinary');
      statusText.value = l10n.get('ui.status.banner_reset', bannerName);
    }

    tenPullResults.value = [];
    currentResultIndex.value = -1;
    selectedHistoryIndex.value = -1;
    historyRows.value = [];
  }

  /** Backward-compatible alias for callers using the previous action name. */
  const resetCurrentBanner = resetActivePity;

  function closeTenPullPanel(): void {
    const system = currentSystem.value;
    if (system) {
      for (let index = tenPullResults.value.length - 1; index >= 0; index--) {
        if (tenPullResults.value[index].Rarity === ItemRarity.Gold) {
          currentResultIndex.value =
            system.History.length - tenPullResults.value.length + index;
          break;
        }
      }
    }
    tenPullResults.value = [];
  }

  function setTenPullPanelEnabled(enabled: boolean): void {
    tenPullPanelEnabled.value = enabled;
    try {
      localStorage.setItem(TOGGLE_STORAGE_KEY, String(enabled));
    } catch { /* best-effort */ }
    if (!enabled) {
      tenPullResults.value = [];  // dismiss open panel
    }
  }

  // ═══════════════════════════════════════════════════════════════
  //  History navigation (replaces MainViewModel.NavigatePrev/Next)
  // ═══════════════════════════════════════════════════════════════

  function navigatePrev(): void {
    const sys = currentSystem.value;
    if (!sys || sys.History.length === 0) return;
    let newIdx = currentResultIndex.value - 1;
    if (newIdx < 0) newIdx = sys.History.length - 1;
    currentResultIndex.value = newIdx;
  }

  function navigateNext(): void {
    const sys = currentSystem.value;
    if (!sys || sys.History.length === 0) return;
    let newIdx = currentResultIndex.value + 1;
    if (newIdx >= sys.History.length) newIdx = 0;
    currentResultIndex.value = newIdx;
  }

  /**
   * Jump the result card to a specific history index (called from row click).
   * Sets BOTH currentResultIndex (card) and selectedHistoryIndex (table highlight).
   * @param historyIndex - 0-based index into currentSystem.History
   */
  function navigateTo(historyIndex: number): void {
    const sys = currentSystem.value;
    if (!sys || sys.History.length === 0) return;
    if (historyIndex < 0 || historyIndex >= sys.History.length) return;
    currentResultIndex.value = historyIndex;
    selectedHistoryIndex.value = historyIndex;
  }

  // ═══════════════════════════════════════════════════════════════
  //  History helpers
  // ═══════════════════════════════════════════════════════════════

  /**
   * Rebuild historyRows from currentSystem.History (newest first).
   * Called on banner switch.
   * Mirrors HistoryPanelViewModel.ReloadAllHistoryAsync.
   */
  function reloadAllHistory(): void {
    const sys = currentSystem.value;
    if (!sys) { historyRows.value = []; return; }

    const rows: HistoryRow[] = [];
    for (let i = sys.History.length - 1; i >= 0; i--) {
      rows.push(itemToHistoryRow(sys.History[i], i + 1));
    }
    historyRows.value = rows;
  }

  // ═══════════════════════════════════════════════════════════════
  //  Custom pool helpers
  // ═══════════════════════════════════════════════════════════════

  /**
   * Generate the default banner title from gold item name and pool type.
   * Format: "{gold-item-localized-name} ({pool-type-localized})"
   */
  function getDefaultTitle(goldItemEnglishName: string, poolType: 'Avatar' | 'LightCone'): string {
    const goldLocalized = l10n.getItemName(goldItemEnglishName);
    const typeKey = poolType === 'Avatar'
      ? 'ui.custom.type.avatar'
      : 'ui.custom.type.lightcone';
    const typeLocalized = l10n.get(typeKey);
    return `${goldLocalized} (${typeLocalized})`;
  }

  /**
   * Add a custom banner to the end of the banners list.
   * Creates a GachaSystem for it using shared pools from the ordinary banner.
   */
  function addCustomBanner(config: CustomPoolConfigDto): void {
    const gachaType = config.poolType === 'Avatar'
      ? GachaType.EventAvatar
      : GachaType.EventLightCone;

    const eventGold: ItemData[] = [toItemData(config.goldItem)];
    const eventPurple: ItemData[] = config.purpleItems.map(toItemData);

    if (!isLoaded.value) {
      console.error('[GachaStore] Cannot add custom banner: ordinary system not initialized.');
      return;
    }

    const goldPool = gachaType === GachaType.EventAvatar
      ? [...eventGold, ...celestialGoldItems]
      : [...eventGold, ...standardGoldLightCones];
    const sys = new GachaSystem(
      gachaType,
      goldPool,
      eventGold,
      standardPurpleItems,
      eventPurple,
      standardBlueItems,
    );
    const sharedSystem = new GachaSystem(
      gachaType,
      goldPool,
      eventGold,
      standardPurpleItems,
      eventPurple,
      standardBlueItems,
      gachaType === GachaType.EventAvatar
        ? sharedAvatarState
        : sharedLightConeState,
    );

    const bannerKey = `custom_${config.id}`;
    const displayName = config.customTitle
      || getDefaultTitle(config.goldItem.name!, config.poolType);

    banners.value.push({
      system: sys,
      sharedSystem,
      bannerKey,
      displayName,
      isCustom: true,
      customPoolId: config.id,
    });
  }

  /**
   * Remove a custom banner by its pool config ID.
   */
  function removeCustomBanner(poolId: string): void {
    const idx = banners.value.findIndex(
      b => b.isCustom && b.customPoolId === poolId
    );
    if (idx === -1) return;

    if (selectedBannerIndex.value === idx) {
      selectBanner(0);
    } else if (selectedBannerIndex.value > idx) {
      selectedBannerIndex.value--;
    }

    banners.value.splice(idx, 1);
  }

  // ═══════════════════════════════════════════════════════════════
  //  Static helpers
  // ═══════════════════════════════════════════════════════════════

  /**
   * Convert an ItemData + 1-based index to a HistoryRow.
   * Mirrors HistoryItemDisplay.FromItemData().
   */
  function itemToHistoryRow(item: ItemData, index: number): HistoryRow {
    const getLoc = (key: string) => l10n.get(key);
    return {
      index,
      name:         l10n.getItemName(item.Name),
      rarityStars:  rarityToStarsFn(item.Rarity),
      rarity:       item.Rarity,
      typeLabel:    item.Type === ItemType.Avatar
                      ? l10n.get('ui.history.type.avatar')
                      : l10n.get('ui.history.type.lightcone_short'),
      pathLabel:    formatPathFn(item.Path, getLoc),
      elementType:  item.ElementType,
      elementLabel: formatElementFn(item.ElementType, item.Type, getLoc),
    };
  }

  return {
    // State
    banners, selectedBannerIndex, isLoaded, loadError, pityMode,
    historyRows, currentResultIndex, selectedHistoryIndex, statusText,
    // Computed
    selectedBanner, currentSystem, effectivePityMode, supportsSharedPity,
    // Actions
    initialize, selectBanner, setPityMode, pull,
    resetActivePity, resetCurrentBanner,
    navigatePrev, navigateNext, navigateTo, reloadAllHistory,
    addCustomBanner, removeCustomBanner,
    tenPullResults, tenPullPanelEnabled, closeTenPullPanel, setTenPullPanelEnabled,
  };
});
