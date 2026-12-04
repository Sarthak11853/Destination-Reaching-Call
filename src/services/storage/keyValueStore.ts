import AsyncStorage from '@react-native-async-storage/async-storage';

/** Minimal storage contract, so persistence can be swapped (SQLite, MMKV) or faked in tests. */
export interface KeyValueStore {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

export const asyncKeyValueStore: KeyValueStore = AsyncStorage;

export function memoryKeyValueStore(): KeyValueStore & { dump(): Record<string, string> } {
  const data = new Map<string, string>();
  return {
    getItem: async (k) => data.get(k) ?? null,
    setItem: async (k, v) => void data.set(k, v),
    removeItem: async (k) => void data.delete(k),
    dump: () => Object.fromEntries(data),
  };
}
