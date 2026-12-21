// Sinkronisasi antrean offline (outbox) ke server.
//
// Aturan:
//  - Item dikirim berurutan. POST /sessions idempoten lewat client_uuid, jadi
//    pengiriman ulang (mis. koneksi putus di tengah jalan) tidak menggandakan data.
//  - Koneksi putus (status 0), 401, atau 5xx -> berhenti dan coba lagi nanti.
//  - Ditolak server (400/404/409/422) -> item diberi tanda error dan TIDAK
//    dicoba lagi otomatis; pengguna bisa melihat dan membuangnya di Riwayat.
import { api, ApiError } from "./api.js";
import { outbox } from "./idb.js";

/** Pesan error yang ramah untuk ditampilkan di item yang gagal. */
function describeFailure(err) {
  const f = err.fields || {};
  return f.category_id || f.ended_at || f.started_at || f.description || err.message;
}

/** Kirim satu item. Mengembalikan "synced" atau "skipped". */
async function processItem(item) {
  if (item.kind === "replace_active") {
    // Sesi ini dulu berjalan di server lalu dihentikan saat offline. Pastikan
    // sesi itu memang masih aktif di server; kalau sudah selesai di perangkat
    // lain, jangan menggandakan atau menghapus apa pun.
    const current = await api.get("/sessions/active", undefined, { fresh: true });
    if (!current?.data || current.data.id !== item.serverId) return "skipped";

    await api.post("/sessions", item.payload);
    try {
      await api.del(`/sessions/${item.serverId}`);
    } catch (err) {
      if (!(err instanceof ApiError) || err.status !== 404) throw err;
    }
    return "synced";
  }

  await api.post("/sessions", item.payload);
  return "synced";
}

async function runSync(userId) {
  const items = (await outbox.all(userId)).filter((i) => !i.hold && !i.error);
  let synced = 0;
  let failed = 0;

  for (const item of items) {
    try {
      const result = await processItem(item);
      await outbox.remove(item.uuid);
      if (result === "synced") synced += 1;
    } catch (err) {
      const retryLater = !(err instanceof ApiError) || err.status === 0 || err.status === 401 || err.status >= 500;
      if (retryLater) return { synced, failed, stopped: true };
      await outbox.update(item.uuid, { error: describeFailure(err) });
      failed += 1;
    }
  }
  return { synced, failed, stopped: false };
}

/**
 * Kirim semua item milik userId. Memakai Web Locks (jika ada) agar dua tab
 * tidak menyinkronkan bersamaan.
 */
export function syncOutbox(userId) {
  const locks = typeof navigator !== "undefined" ? navigator.locks : undefined;
  if (locks?.request) return locks.request("ontrack-sync", () => runSync(userId));
  return runSync(userId);
}
