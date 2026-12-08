export interface OfflineQueuedOp {
  idempotency_key: string;
  entity_type: "ATTENDANCE" | "TIMING_SESSION" | "RACE_TIMING" | "EVENT_CHECKIN";
  payload: Record<string, unknown>;
  created_at?: string;
}

const DB_NAME = "irsspl_offline_v1";
const DB_VERSION = 1;
const QUEUE_STORE = "sync_queue";
const CACHE_STORE = "kv_cache";

function openOfflineDb(): Promise<IDBDatabase | null> {
  if (typeof window === "undefined" || !("indexedDB" in window)) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(QUEUE_STORE)) {
          db.createObjectStore(QUEUE_STORE, { keyPath: "storage_id" });
        }
        if (!db.objectStoreNames.contains(CACHE_STORE)) {
          db.createObjectStore(CACHE_STORE, { keyPath: "cache_key" });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function lsQueueKey(scopeKey: string): string {
  return `irsspl_idb_fallback_q_${scopeKey}`;
}

export const offlineQueueStore = {
  async list(scopeKey: string): Promise<OfflineQueuedOp[]> {
    const db = await openOfflineDb();
    if (!db) {
      if (typeof window === "undefined") return [];
      try {
        return JSON.parse(window.localStorage.getItem(lsQueueKey(scopeKey)) || "[]") as OfflineQueuedOp[];
      } catch {
        return [];
      }
    }
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(QUEUE_STORE, "readonly");
        const req = tx.objectStore(QUEUE_STORE).getAll();
        req.onsuccess = () => {
          const all = (req.result || []) as Array<OfflineQueuedOp & { scope_key?: string }>;
          resolve(
            all
              .filter((row) => row.scope_key === scopeKey)
              .map(({ idempotency_key, entity_type, payload, created_at }) => ({
                idempotency_key,
                entity_type,
                payload,
                created_at,
              }))
          );
        };
        req.onerror = () => resolve([]);
      } catch {
        resolve([]);
      }
    });
  },

  async enqueue(scopeKey: string, op: OfflineQueuedOp): Promise<void> {
    const record = {
      ...op,
      created_at: op.created_at || new Date().toISOString(),
      scope_key: scopeKey,
      storage_id: `${scopeKey}::${op.idempotency_key}`,
    };
    const db = await openOfflineDb();
    if (!db) {
      if (typeof window === "undefined") return;
      const existing = await this.list(scopeKey);
      const next = [...existing.filter((x) => x.idempotency_key !== op.idempotency_key), op];
      window.localStorage.setItem(lsQueueKey(scopeKey), JSON.stringify(next));
      return;
    }
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(QUEUE_STORE, "readwrite");
        tx.objectStore(QUEUE_STORE).put(record);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  },

  async remove(scopeKey: string, idempotencyKey: string): Promise<void> {
    const db = await openOfflineDb();
    if (!db) {
      if (typeof window === "undefined") return;
      const existing = await this.list(scopeKey);
      window.localStorage.setItem(
        lsQueueKey(scopeKey),
        JSON.stringify(existing.filter((x) => x.idempotency_key !== idempotencyKey))
      );
      return;
    }
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(QUEUE_STORE, "readwrite");
        tx.objectStore(QUEUE_STORE).delete(`${scopeKey}::${idempotencyKey}`);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  },

  async clear(scopeKey: string): Promise<void> {
    const items = await this.list(scopeKey);
    await Promise.all(items.map((item) => this.remove(scopeKey, item.idempotency_key)));
  },
};

export const offlineCacheStore = {
  async put<T>(cacheKey: string, value: T): Promise<void> {
    const entry = { cache_key: cacheKey, value, updated_at: new Date().toISOString() };
    const db = await openOfflineDb();
    if (!db) {
      if (typeof window !== "undefined") {
        window.localStorage.setItem(`irsspl_kv_${cacheKey}`, JSON.stringify(entry));
      }
      return;
    }
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(CACHE_STORE, "readwrite");
        tx.objectStore(CACHE_STORE).put(entry);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  },

  async get<T>(cacheKey: string): Promise<{ value: T; updated_at: string } | null> {
    const db = await openOfflineDb();
    if (!db) {
      if (typeof window === "undefined") return null;
      try {
        const raw = window.localStorage.getItem(`irsspl_kv_${cacheKey}`);
        return raw ? (JSON.parse(raw) as { value: T; updated_at: string }) : null;
      } catch {
        return null;
      }
    }
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(CACHE_STORE, "readonly");
        const req = tx.objectStore(CACHE_STORE).get(cacheKey);
        req.onsuccess = () => {
          const row = req.result as { value: T; updated_at: string } | undefined;
          resolve(row ? { value: row.value, updated_at: row.updated_at } : null);
        };
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  },
};
