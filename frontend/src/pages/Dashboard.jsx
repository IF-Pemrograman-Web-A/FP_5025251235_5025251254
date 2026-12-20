import { useEffect, useRef, useState } from "react";
import { api } from "../lib/api.js";
import { formatClock } from "../lib/format.js";
import { useAuth } from "../context/AuthContext.jsx";
import { useCategories } from "../context/CategoryContext.jsx";
import { useToast } from "../context/ToastContext.jsx";
import SummaryCard from "../components/SummaryCard.jsx";
import TodayCard from "../components/TodayCard.jsx";
import OnlineChip from "../components/OnlineChip.jsx";
import CategoryFormModal from "../components/CategoryFormModal.jsx";
import DescriptionModal from "../components/DescriptionModal.jsx";

export default function Dashboard() {
  const { user } = useAuth();
  const toast = useToast();
  const { categories, loading: catLoading, reload: reloadCategories } = useCategories();

  const [active, setActive] = useState(null);
  const [booting, setBooting] = useState(true);
  const [selectedId, setSelectedId] = useState(null);
  const [elapsed, setElapsed] = useState(0);
  const [busy, setBusy] = useState(false);
  const [finished, setFinished] = useState(null);
  const [newCategory, setNewCategory] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const refresh = () => setRefreshKey((k) => k + 1);
  const startRef = useRef(null);

  // Setelah dialog "Sesi selesai" tertutup, tombol Stop sudah hilang: kembalikan fokus ke Start.
  const closeFinished = () => {
    setFinished(null);
    requestAnimationFrame(() => startRef.current?.focus());
  };

  // Pulihkan sesi yang masih berjalan (mis. setelah refresh halaman).
  useEffect(() => {
    let cancelled = false;
    api
      .get("/sessions/active")
      .then((res) => {
        if (cancelled) return;
        setActive(res.data);
        if (res.data) setSelectedId(res.data.category_id);
      })
      .catch((err) => !cancelled && toast.error(err.message))
      .finally(() => !cancelled && setBooting(false));
    return () => {
      cancelled = true;
    };
  }, [toast]);

  // Pilih kategori pertama secara default.
  useEffect(() => {
    if (selectedId == null && categories.length) setSelectedId(categories[0].id);
  }, [categories, selectedId]);

  // Jam berdetak dari waktu mulai di server, sehingga tetap akurat setelah refresh.
  useEffect(() => {
    if (!active) {
      setElapsed(0);
      return undefined;
    }
    const startedAt = new Date(active.started_at).getTime();
    const tick = () => setElapsed(Math.max(0, Math.floor((Date.now() - startedAt) / 1000)));
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [active]);

  useEffect(() => {
    if (!active) return undefined;
    const original = document.title;
    document.title = `${formatClock(elapsed)} · OnTrack`;
    return () => {
      document.title = original;
    };
  }, [active, elapsed]);

  async function start() {
    if (!selectedId) {
      toast.error("Buat atau pilih kategori dulu sebelum memulai.");
      return;
    }
    setBusy(true);
    try {
      const res = await api.post("/sessions/start", { category_id: selectedId });
      setActive(res.data);
    } catch (err) {
      toast.error(err.message);
      // Jika ternyata sudah ada sesi berjalan di perangkat lain, ambil statusnya.
      if (err.status === 409) api.get("/sessions/active").then((r) => setActive(r.data)).catch(() => {});
    } finally {
      setBusy(false);
    }
  }

  async function stop() {
    setBusy(true);
    try {
      const res = await api.post("/sessions/stop", {});
      setActive(null);
      setFinished(res.data);
      refresh();
      reloadCategories();
    } catch (err) {
      toast.error(err.message);
      if (err.status === 409) setActive(null);
    } finally {
      setBusy(false);
    }
  }

  const running = Boolean(active);
  const shownCategory = running
    ? { name: active.category_name }
    : categories.find((c) => c.id === selectedId) ?? null;

  return (
    <>
      <header className="mb-[22px] flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1>Halo, {user.name.split(" ")[0]}</h1>
          <p className="text-muted">Pilih kategori, tekan Start, dan waktumu tercatat otomatis.</p>
        </div>
        <OnlineChip />
      </header>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-[18px] min-[1101px]:grid-cols-[minmax(0,1fr)_300px]">
        <div className="grid min-w-0 content-start gap-[18px]">
          {/* Timer */}
          <section className="card bg-rose" aria-labelledby="timer-judul">
            <span aria-hidden="true" className="absolute -right-10 -top-10 size-[150px] rounded-full bg-sun opacity-80" />
            <div className="relative z-10 flex flex-wrap items-center gap-2.5">
              <h2 id="timer-judul" className="text-sm font-normal">
                Kategori aktif
              </h2>
              {shownCategory ? (
                <span className="rounded-full bg-ink px-3.5 py-[3px] text-sm font-medium text-white">{shownCategory.name}</span>
              ) : (
                <span className="note">belum ada</span>
              )}
            </div>

            <div
              role="timer"
              aria-label="Waktu sesi berjalan"
              className="relative z-10 my-3 mb-[18px] text-[44px] leading-[1.1] font-semibold tracking-[-0.04em] tabular-nums min-[400px]:text-[52px] min-[821px]:text-[72px]"
            >
              {formatClock(elapsed)}
            </div>

            <div className="relative z-10 flex flex-wrap items-center gap-4">
              {running ? (
                <button type="button" className="btn btn-danger" onClick={stop} disabled={busy}>
                  {busy ? "Menghentikan…" : "Stop"}
                </button>
              ) : (
                <button ref={startRef} type="button" className="btn btn-dark" onClick={start} disabled={busy || booting || catLoading}>
                  {busy ? "Memulai…" : "Start"}
                </button>
              )}
              <span className="text-sm" role="status">
                {booting ? "Memeriksa sesi…" : running ? "Sesi sedang berjalan" : "Timer belum berjalan"}
              </span>
            </div>
          </section>

          {/* Pilih kategori */}
          <section className="card card-white" aria-labelledby="pilih-kategori-judul">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <h2 id="pilih-kategori-judul">Pilih kategori</h2>
              <button type="button" className="text-sm font-medium underline" onClick={() => setNewCategory(true)}>
                Kategori baru
              </button>
            </div>
            {catLoading ? (
              <p role="status" className="note">
                Memuat kategori…
              </p>
            ) : categories.length === 0 ? (
              <p className="note">Belum ada kategori. Buat satu lewat "Kategori baru" untuk mulai mencatat.</p>
            ) : (
              <div role="radiogroup" aria-label="Kategori sesi" className="flex flex-wrap gap-2.5">
                {categories.map((c) => {
                  const selected = c.id === selectedId;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      disabled={running}
                      onClick={() => setSelectedId(c.id)}
                      className={`flex min-w-0 max-w-full cursor-pointer items-center gap-2.5 rounded-full border-[1.5px] py-2 pr-4 pl-2.5 font-medium transition-colors hover:border-ink disabled:cursor-not-allowed disabled:opacity-60 ${
                        selected ? "border-ink bg-sand ring-1 ring-ink" : "border-line"
                      }`}
                    >
                      <span aria-hidden="true" className="size-6 shrink-0 rounded-full border border-ink/25" style={{ background: c.color }} />
                      <span className="min-w-0 truncate">{c.name}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          <SummaryCard refreshKey={refreshKey} />
        </div>

        <aside className="grid content-start gap-[18px]" aria-label="Informasi samping">
          <TodayCard refreshKey={refreshKey} />
        </aside>
      </div>

      {finished && (
        <DescriptionModal
          session={finished}
          onClose={closeFinished}
          onSaved={() => {
            closeFinished();
            refresh();
          }}
        />
      )}
      {newCategory && (
        <CategoryFormModal
          onClose={() => setNewCategory(false)}
          onSaved={(cat) => {
            setNewCategory(false);
            setSelectedId(cat.id);
            reloadCategories();
          }}
        />
      )}
    </>
  );
}
