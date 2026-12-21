import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { api } from "../lib/api.js";
import { outbox } from "../lib/idb.js";
import { syncOutbox } from "../lib/sync.js";
import { toYMD } from "../lib/format.js";
import { useAuth } from "./AuthContext.jsx";
import { useToast } from "./ToastContext.jsx";

const OfflineContext = createContext(null);

const RETRY_MS = 20_000;

const readOnline = () => (typeof navigator === "undefined" ? true : navigator.onLine);

/**
 * Menyimpan status koneksi + antrean sesi offline, dan menyinkronkannya otomatis
 * saat kembali online, saat tab dibuka lagi, dan berkala selama masih ada antrean.
 *
 * dataVersion bertambah setiap sinkronisasi berhasil; halaman memakainya untuk memuat ulang data.
 */
export function OfflineProvider({ children }) {
  const { user } = useAuth();
  const toast = useToast();
  const userId = user?.id ?? null;

  const [online, setOnline] = useState(readOnline);
  const [pending, setPending] = useState([]);
  const [syncing, setSyncing] = useState(false);
  const [dataVersion, setDataVersion] = useState(0);
  const syncingRef = useRef(false);

  const refreshPending = useCallback(async () => {
    if (!userId) {
      setPending([]);
      return;
    }
    try {
      setPending(await outbox.all(userId));
    } catch {
      setPending([]);
    }
  }, [userId]);

  const syncNow = useCallback(async () => {
    if (!userId || syncingRef.current) return;
    syncingRef.current = true;
    setSyncing(true);
    try {
      const result = await syncOutbox(userId);
      await refreshPending();
      if (result.synced > 0) {
        // Segarkan salinan "sesi aktif" agar tidak tertinggal data lama (mis. setelah replace_active).
        await api.get("/sessions/active").catch(() => {});
        toast.success(`${result.synced} sesi yang dibuat offline berhasil disinkronkan.`);
        setDataVersion((v) => v + 1);
      }
      if (result.failed > 0) {
        toast.error(`${result.failed} sesi ditolak server. Lihat di Riwayat sesi.`);
      }
    } catch {
      /* penyimpanan lokal bermasalah: coba lagi pada pemicu berikutnya */
    } finally {
      syncingRef.current = false;
      setSyncing(false);
    }
  }, [userId, refreshPending, toast]);

  /** Simpan item ke antrean; kirim segera jika online dan tidak ditahan. */
  const enqueue = useCallback(
    async (item) => {
      await outbox.add({ ...item, userId });
      await refreshPending();
      if (!item.hold && readOnline()) syncNow();
    },
    [userId, refreshPending, syncNow],
  );

  /** Lepas item yang ditahan (opsional sambil mengubah isinya), lalu sinkronkan. */
  const release = useCallback(
    async (uuid, patch = {}) => {
      try {
        await outbox.update(uuid, { ...patch, hold: false });
        await refreshPending();
      } catch {
        /* abaikan */
      }
      if (readOnline()) syncNow();
    },
    [refreshPending, syncNow],
  );

  const discard = useCallback(
    async (uuid) => {
      await outbox.remove(uuid);
      await refreshPending();
    },
    [refreshPending],
  );

  // Status koneksi perangkat.
  useEffect(() => {
    const up = () => setOnline(true);
    const down = () => setOnline(false);
    window.addEventListener("online", up);
    window.addEventListener("offline", down);
    return () => {
      window.removeEventListener("online", up);
      window.removeEventListener("offline", down);
    };
  }, []);

  // Saat pengguna masuk: lepas "hold" sisa sesi sebelumnya, lalu muat antrean.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!userId) return setPending([]);
      try {
        await outbox.releaseHolds(userId);
      } catch {
        /* abaikan */
      }
      if (!cancelled) await refreshPending();
    })();
    return () => {
      cancelled = true;
    };
  }, [userId, refreshPending]);

  // Pemicu sinkronisasi: kembali online, aplikasi dibuka, dan berkala.
  useEffect(() => {
    if (!userId || !online) return undefined;
    syncNow();
    const onVisible = () => document.visibilityState === "visible" && syncNow();
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [userId, online, syncNow]);

  const hasWaiting = pending.some((p) => !p.error);
  useEffect(() => {
    if (!userId || !online || !hasWaiting) return undefined;
    const id = setInterval(syncNow, RETRY_MS);
    return () => clearInterval(id);
  }, [userId, online, hasWaiting, syncNow]);

  // Siapkan data inti agar halaman utama bisa dibuka saat offline berikutnya.
  useEffect(() => {
    if (!userId || !online) return;
    const today = toYMD(new Date());
    Promise.allSettled([
      api.get("/categories"),
      api.get("/sessions/active"),
      api.get("/sessions", { page: 1, per_page: 10 }),
      api.get("/sessions", { from: today, to: today, per_page: 100 }),
      api.get("/summary", { period: "day", date: today }),
      api.get("/summary", { period: "month" }),
    ]);
  }, [userId, online]);

  const value = useMemo(
    () => ({
      online,
      pending,
      pendingCount: pending.filter((p) => !p.error).length,
      failedCount: pending.filter((p) => p.error).length,
      syncing,
      dataVersion,
      syncNow,
      enqueue,
      release,
      discard,
    }),
    [online, pending, syncing, dataVersion, syncNow, enqueue, release, discard],
  );

  return <OfflineContext.Provider value={value}>{children}</OfflineContext.Provider>;
}

export function useOffline() {
  return useContext(OfflineContext);
}
