import YTMusic from 'ytmusic-api';

let ytInstance: YTMusic | null = null;
let initPromise: Promise<YTMusic> | null = null;
let lastInitError: string | null = null;

export function getYTMusicStatus() {
  return {
    initialized: Boolean(ytInstance),
    initializing: Boolean(initPromise && !ytInstance),
    lastError: lastInitError,
  };
}

export async function getYTMusic(): Promise<YTMusic> {
  if (ytInstance) return ytInstance;
  if (initPromise) return initPromise;

  initPromise = (async () => {
    try {
      const yt = new YTMusic();
      await yt.initialize();
      ytInstance = yt;
      lastInitError = null;
      console.log('YTMusic initialized successfully');
      return yt;
    } catch (err) {
      lastInitError = (err as Error)?.message || 'Failed to initialize YTMusic';
      console.error('Failed to initialize YTMusic:', err);
      initPromise = null;
      throw err;
    }
  })();

  return initPromise;
}

// In-memory cache with TTL (5 minutes default)
interface CacheEntry<T> {
  data: T;
  expiry: number;
}

const cache = new Map<string, CacheEntry<unknown>>();

export function getCached<T>(key: string): T | null {
  const entry = cache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiry) {
    cache.delete(key);
    return null;
  }
  return entry.data as T;
}

export function setCached<T>(key: string, data: T, ttlMs = 5 * 60 * 1000): void {
  cache.set(key, {
    data,
    expiry: Date.now() + ttlMs,
  });

  // Keep cache size bounded
  if (cache.size > 500) {
    const oldestKey = cache.keys().next().value;
    if (oldestKey) cache.delete(oldestKey);
  }
}
