import { defineStore } from 'pinia';
import { ref, computed } from 'vue';
import type { CustomPoolConfigDto } from '@/types';

/** Maximum number of custom pools a user can create. */
const MAX_CUSTOM_POOLS = 10;

export const useCustomPoolStore = defineStore('customPool', () => {
  const pools = ref<CustomPoolConfigDto[]>([]);

  /**
   * Add a new custom pool.
   * Throws if the pool limit has been reached.
   */
  function createPool(config: CustomPoolConfigDto): void {
    if (pools.value.length >= MAX_CUSTOM_POOLS) {
      throw new Error(`Cannot create more than ${MAX_CUSTOM_POOLS} custom pools.`);
    }
    pools.value.push(config);
  }

  /** Remove a custom pool by id. */
  function deletePool(id: string): void {
    const idx = pools.value.findIndex(p => p.id === id);
    if (idx === -1) return;
    pools.value.splice(idx, 1);
  }

  /** True if the user has reached the maximum number of custom pools. */
  const isAtLimit = computed(() => pools.value.length >= MAX_CUSTOM_POOLS);

  /** The maximum allowed custom pools. */
  const maxPools = MAX_CUSTOM_POOLS;

  /**
   * Serialize pools to JSON and trigger a browser file download.
   * Returns false if there are no pools to save.
   */
  function exportToFile(): boolean {
    if (pools.value.length === 0) return false;

    const json = JSON.stringify(pools.value, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);

    const now = new Date();
    const dateStr = now.getFullYear() + '-'
      + String(now.getMonth() + 1).padStart(2, '0') + '-'
      + String(now.getDate()).padStart(2, '0');
    const filename = `hsr-custom-pools-${dateStr}.json`;

    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    return true;
  }

  /**
   * Parse and validate a File object containing custom pool JSON.
   * Returns the parsed and validated pools array.
   * Throws with a user-readable message on failure.
   */
  async function validateImportFile(file: File): Promise<CustomPoolConfigDto[]> {
    let text: string;
    try {
      text = await file.text();
    } catch {
      throw new Error('Failed to read file.');
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      throw new Error('Invalid JSON file.');
    }

    if (!Array.isArray(parsed)) {
      throw new Error('File does not contain an array of pools.');
    }

    const valid: CustomPoolConfigDto[] = [];
    for (const item of parsed) {
      const pool = item as Partial<CustomPoolConfigDto> | null;
      if (
        typeof pool === 'object' && pool !== null &&
        typeof pool.id === 'string' &&
        (pool.poolType === 'Avatar' || pool.poolType === 'LightCone') &&
        typeof pool.goldItem === 'object' && pool.goldItem !== null &&
        Array.isArray(pool.purpleItems) && pool.purpleItems.length === 3
      ) {
        valid.push(pool as CustomPoolConfigDto);
      } else {
        console.warn('[CustomPoolStore] Skipping invalid pool entry:', item);
      }
    }

    if (valid.length === 0) {
      throw new Error('No valid custom pools found in file.');
    }
    return valid;
  }

  /**
   * Replace all current pools with the given array.
   * Enforces the 10-pool limit defensively.
   * Returns the number of pools truncated (0 if none).
   */
  function replaceAll(newPools: CustomPoolConfigDto[]): number {
    const originalLength = newPools.length;
    const truncated = newPools.slice(0, MAX_CUSTOM_POOLS);
    pools.value = truncated;
    return Math.max(0, originalLength - MAX_CUSTOM_POOLS);
  }

  return {
    pools,
    createPool,
    deletePool,
    exportToFile,
    validateImportFile,
    replaceAll,
    isAtLimit,
    maxPools,
  };
});
