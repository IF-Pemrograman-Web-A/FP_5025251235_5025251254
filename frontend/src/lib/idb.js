// Penyimpanan offline di IndexedDB (tanpa library tambahan).
//
//   cache  : salinan respons GET terakhir, dipakai saat server tidak terjangkau
//   outbox : sesi yang dibuat saat offline, menunggu dikirim ke server
//   meta   : data kecil lain (mis. timer yang berjalan secara lokal)
//
// Semua fungsi aman dipanggil walau IndexedDB tidak tersedia (mis. mode private
// di beberapa browser): operasi cache menjadi no-op, outbox melempar error.

const DB_NAME = "ontrack-offline";
const DB_VERSION = 1;
const STORES = {
  cache: { keyPath: "key" },
  outbox: { keyPath: "uuid" },
  meta: { keyPath: "key" },
};
const CACHE_LIMIT = 120;
const CACHE_PRUNE_TO = 80;

let dbPromise = null;

export const idbSupported = () => typeof indexedDB !== "undefined";

function openDb() {
  if (!idbSupported()) return Promise.reject(new Error("IndexedDB tidak tersedia."));
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        for (const [name, opts] of Object.entries(STORES)) {
          if (!db.objectStoreNames.contains(name)) db.createObjectStore(name, opts);
        }
      };
      req.onsuccess = () => {
        const db = req.result;
        db.onversionchange = () => {
          db.close();
          dbPromise = null;
        };
        resolve(db);
      };
      req.onerror = () => reject(req.error);
    }).catch((err) => {
      dbPromise = null;
      throw err;
    });
  }
  return dbPromise;
}

/** Jalankan satu transaksi; fn menerima object store dan boleh mengembalikan IDBRequest. */
async function run(storeName, mode, fn) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, mode);
    const store = tx.objectStore(storeName);
    let result;
    try {
      const out = fn(store);
      if (out && typeof out === "object" && "onsuccess" in out) {
        out.onsuccess = () => {
          result = out.result;
        };
      } else {
        result = out;
      }
    } catch (err) {
      tx.abort();
      reject(err);
      return;
    }
    tx.oncomplete = () => resolve(result);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error ?? new Error("Transaksi IndexedDB dibatalkan."));
  });
}

/** Hanya untuk test: tutup koneksi dan hapus database. */
export async function resetDbForTests() {
  if (dbPromise) {
    try {
      (await dbPromise).close();
    } catch {
      /* abaikan */
    }
    dbPromise = null;
  }
  if (!idbSupported()) return;
  await new Promise((resolve) => {
    const req = indexedDB.deleteDatabase(DB_NAME);
    req.onsuccess = req.onerror = req.onblocked = () => resolve();
  });
}

// ---------- cache respons GET ----------

export const cache = {
  async get(key) {
    try {
      return (await run("cache", "readonly", (s) => s.get(key))) ?? null;
    } catch {
      return null;
    }
  },

  async put(key, data) {
    try {
      await run("cache", "readwrite", (s) => s.put({ key, data, savedAt: Date.now() }));
      this.prune();
    } catch {
      /* cache hanya optimasi, kegagalan boleh diabaikan */
    }
  },

  /** Jaga agar cache tidak membengkak: buang entri paling lama. */
  async prune() {
    try {
      const all = await run("cache", "readonly", (s) => s.getAll());
      if (all.length <= CACHE_LIMIT) return;
      const oldest = all.sort((a, b) => a.savedAt - b.savedAt).slice(0, all.length - CACHE_PRUNE_TO);
      await run("cache", "readwrite", (s) => {
        oldest.forEach((e) => s.delete(e.key));
      });
    } catch {
      /* abaikan */
    }
  },

  async clear() {
    try {
      await run("cache", "readwrite", (s) => s.clear());
    } catch {
      /* abaikan */
    }
  },
};

// ---------- meta ----------

export const meta = {
  async get(key) {
    try {
      const row = await run("meta", "readonly", (s) => s.get(key));
      return row ? row.value : null;
    } catch {
      return null;
    }
  },

  async set(key, value) {
    await run("meta", "readwrite", (s) => s.put({ key, value }));
  },

  async del(key) {
    try {
      await run("meta", "readwrite", (s) => s.delete(key));
    } catch {
      /* abaikan */
    }
  },

  async keys() {
    try {
      return await run("meta", "readonly", (s) => s.getAllKeys());
    } catch {
      return [];
    }
  },
};

/** Kunci timer lokal per pengguna, supaya akun lain tidak melihat timer ini. */
export const activeLocalKey = (userId) => `activeLocal:${userId}`;

// ---------- outbox ----------
//
// Bentuk item:
//   { uuid, userId, kind: "create" | "replace_active", payload, serverId?,
//     label: { category_name, category_color }, createdAt, hold?, error? }
//
//   create          -> POST /sessions (sesi selesai yang dibuat offline)
//   replace_active  -> sesi yang berjalan di server dihentikan saat offline:
//                      kirim sesi lengkap, lalu hapus sesi aktif di server.

export const outbox = {
  async add(item) {
    await run("outbox", "readwrite", (s) => s.put({ createdAt: new Date().toISOString(), ...item }));
  },

  async all(userId) {
    const rows = await run("outbox", "readonly", (s) => s.getAll());
    return rows.filter((r) => r.userId === userId).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  },

  async get(uuid) {
    return (await run("outbox", "readonly", (s) => s.get(uuid))) ?? null;
  },

  /** Ubah sebagian field; tidak melakukan apa-apa jika item sudah tidak ada. */
  async update(uuid, patch) {
    const current = await this.get(uuid);
    if (!current) return false;
    await run("outbox", "readwrite", (s) => s.put({ ...current, ...patch }));
    return true;
  },

  async remove(uuid) {
    await run("outbox", "readwrite", (s) => s.delete(uuid));
  },

  /** Lepas semua item yang sedang "ditahan" (dialog deskripsi tidak mungkin terbuka lagi). */
  async releaseHolds(userId) {
    const rows = await this.all(userId);
    await Promise.all(rows.filter((r) => r.hold).map((r) => this.update(r.uuid, { hold: false })));
  },
};

/** Dipanggil saat logout: hapus cache dan data sementara, tapi pertahankan antrean dan timer lokal. */
export async function clearUserData() {
  await cache.clear();
  const keys = await meta.keys();
  await Promise.all(keys.filter((k) => !String(k).startsWith("activeLocal:")).map((k) => meta.del(k)));
}
