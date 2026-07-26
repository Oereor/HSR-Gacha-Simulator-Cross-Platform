import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { useCustomPoolStore } from './useCustomPoolStore';
import type { CustomPoolConfigDto } from '@/types';

function pool(id: string): CustomPoolConfigDto {
  const purpleItem = { type: 'Avatar', rarity: 'Purple', name: 'Purple' };
  return {
    id,
    poolType: 'Avatar',
    goldItem: { type: 'Avatar', rarity: 'Gold', name: 'Gold' },
    purpleItems: [purpleItem, purpleItem, purpleItem],
    customTitle: '',
    createdAt: 1,
  };
}

function fileWithText(text: string): File {
  return { text: async () => text } as File;
}

beforeEach(() => {
  setActivePinia(createPinia());
});

describe('custom pool store', () => {
  it('creates, deletes, and limits pools to ten', () => {
    const store = useCustomPoolStore();
    for (let index = 0; index < 10; index++) {
      store.createPool(pool(String(index)));
    }

    expect(store.isAtLimit).toBe(true);
    expect(() => store.createPool(pool('overflow'))).toThrow(
      'Cannot create more than 10 custom pools.',
    );

    store.deletePool('5');
    store.deletePool('missing');
    expect(store.pools).toHaveLength(9);
  });

  it('imports valid entries and warns while skipping invalid ones', async () => {
    const store = useCustomPoolStore();
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

    const result = await store.validateImportFile(fileWithText(JSON.stringify([
      pool('valid'),
      { id: 'invalid' },
    ])));

    expect(result).toEqual([pool('valid')]);
    expect(warn).toHaveBeenCalledOnce();
  });

  it('preserves import error messages and truncation count', async () => {
    const store = useCustomPoolStore();

    await expect(store.validateImportFile(fileWithText('{'))).rejects.toThrow(
      'Invalid JSON file.',
    );
    await expect(store.validateImportFile(fileWithText('{}'))).rejects.toThrow(
      'File does not contain an array of pools.',
    );

    const pools = Array.from({ length: 12 }, (_, index) => pool(String(index)));
    expect(store.replaceAll(pools)).toBe(2);
    expect(store.pools).toHaveLength(10);
  });
});
