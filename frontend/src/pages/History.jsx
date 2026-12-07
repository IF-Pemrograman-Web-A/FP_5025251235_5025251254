import { useEffect, useState } from "react";
import { api } from "../lib/api.js";
import { formatClock, formatHM, relativeDay } from "../lib/format.js";
import { useCategories } from "../context/CategoryContext.jsx";
import { useToast } from "../context/ToastContext.jsx";
import Field from "../components/Field.jsx";
import SessionFormModal from "../components/SessionFormModal.jsx";
import ConfirmDialog from "../components/ConfirmDialog.jsx";

const EMPTY_FILTER = { category_id: "", from: "", to: "" };
const PER_PAGE = 10;

export default function History() {
  const toast = useToast();
  const { categories, reload: reloadCategories } = useCategories();

  const [draft, setDraft] = useState(EMPTY_FILTER);
  const [applied, setApplied] = useState(EMPTY_FILTER);
  const [page, setPage] = useState(1);
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);

  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState(null);
  const [deleting, setDeleting] = useState(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError("");
    api
      .get("/sessions", { ...applied, page, per_page: PER_PAGE })
      .then((res) => !cancelled && setResult(res))
      .catch((err) => !cancelled && setError(err.message))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [applied, page, refreshKey]);

  const refresh = () => setRefreshKey((k) => k + 1);

  function applyFilter(e) {
    e.preventDefault();
    if (draft.from && draft.to && draft.from > draft.to) {
      toast.error('Tanggal "Dari" tidak boleh setelah "Sampai".');
      return;
    }
    setPage(1);
    setApplied(draft);
  }

  function resetFilter() {
    setDraft(EMPTY_FILTER);
    setApplied(EMPTY_FILTER);
    setPage(1);
  }

  async function removeSession() {
    try {
      await api.del(`/sessions/${deleting.id}`);
      toast.success("Sesi dihapus.");
      // Jika baris terakhir di halaman ini dihapus, mundur satu halaman.
      if (result.data.length === 1 && page > 1) setPage((p) => p - 1);
      setDeleting(null);
      refresh();
      reloadCategories();
    } catch (err) {
      toast.error(err.message);
      setDeleting(null);
    }
  }

  const rows = result?.data ?? [];
  const meta = result?.meta;
  const set = (key) => (e) => setDraft((d) => ({ ...d, [key]: e.target.value }));

  return (
    <>
      <header className="mb-[22px] flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1>Riwayat sesi</h1>
          <p className="text-muted">Lihat, ubah, tambah, dan hapus sesi.</p>
        </div>
        <button type="button" className="btn btn-dark" onClick={() => setCreating(true)} disabled={categories.length === 0}>
          Tambah sesi manual
        </button>
      </header>

      <form
        onSubmit={applyFilter}
        className="card mb-[18px] grid grid-cols-[repeat(3,1fr)_auto] items-end gap-3.5 bg-sand max-[820px]:grid-cols-1"
        aria-label="Filter riwayat"
      >
        <Field label="Kategori" className="mb-0!">
          {(p) => (
            <select {...p} value={draft.category_id} onChange={set("category_id")}>
              <option value="">Semua kategori</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          )}
        </Field>
        <Field label="Dari tanggal" className="mb-0!">
          {(p) => <input {...p} type="date" value={draft.from} onChange={set("from")} />}
        </Field>
        <Field label="Sampai tanggal" className="mb-0!">
          {(p) => <input {...p} type="date" value={draft.to} onChange={set("to")} />}
        </Field>
        <div className="flex gap-2">
          <button type="submit" className="btn btn-dark">
            Terapkan filter
          </button>
          <button type="button" className="btn btn-ghost" onClick={resetFilter}>
            Reset
          </button>
        </div>
      </form>

      <section className="card card-white" aria-label="Daftar sesi" aria-busy={loading}>
        {error ? (
          <p role="alert" className="font-medium text-alert">
            {error}
          </p>
        ) : !result ? (
          <p role="status" className="note">
            Memuat riwayat…
          </p>
        ) : rows.length === 0 ? (
          <p className="note">Tidak ada sesi yang cocok. Coba ubah filter atau tambahkan sesi baru.</p>
        ) : (
          <ul className={loading ? "opacity-60" : ""}>
            {rows.map((s) => (
              <li
                key={s.id}
                className="grid grid-cols-[14px_1fr_190px_90px_auto] items-center gap-x-3.5 gap-y-1 border-b border-[#e3dac6] py-3.5 last:border-0 max-[1100px]:grid-cols-[14px_1fr_auto]"
              >
                <i
                  aria-hidden="true"
                  className="size-3.5 rounded-full border-2 border-ink"
                  style={{ background: s.category_color }}
                />
                <div className="grid">
                  <b>{s.category_name}</b>
                  <small className="text-muted">{s.description || "Tanpa deskripsi"}</small>
                </div>
                <span className="text-sm text-muted max-[1100px]:col-start-2 max-[1100px]:row-start-2">
                  {relativeDay(s.started_at)}, {formatHM(s.started_at)}
                  {s.ended_at ? ` - ${formatHM(s.ended_at)}` : " - berjalan"}
                </span>
                <b className="tabular-nums max-[1100px]:col-start-3 max-[1100px]:row-start-1">
                  {s.duration_seconds == null ? "—" : formatClock(s.duration_seconds)}
                </b>
                <div className="flex gap-2 max-[1100px]:col-span-2 max-[1100px]:col-start-2 max-[1100px]:row-start-3">
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm hover:bg-ink hover:text-white"
                    onClick={() => setEditing(s)}
                    aria-label={`Ubah sesi ${s.category_name} ${relativeDay(s.started_at)}`}
                  >
                    Ubah
                  </button>
                  <button
                    type="button"
                    className="btn btn-outline-danger btn-sm"
                    onClick={() => setDeleting(s)}
                    aria-label={`Hapus sesi ${s.category_name} ${relativeDay(s.started_at)}`}
                  >
                    Hapus
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}

        {meta && meta.total_pages > 1 && (
          <nav aria-label="Halaman riwayat" className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#e3dac6] pt-4">
            <span className="note" aria-live="polite">
              Halaman {meta.page} dari {meta.total_pages} · {meta.total} sesi
            </span>
            <div className="flex gap-2">
              <button type="button" className="btn btn-ghost btn-sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                Sebelumnya
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                disabled={page >= meta.total_pages}
                onClick={() => setPage((p) => p + 1)}
              >
                Berikutnya
              </button>
            </div>
          </nav>
        )}
      </section>

      {creating && (
        <SessionFormModal
          onClose={() => setCreating(false)}
          onSaved={() => {
            setCreating(false);
            refresh();
            reloadCategories();
          }}
        />
      )}
      {editing && (
        <SessionFormModal
          session={editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            refresh();
            reloadCategories();
          }}
        />
      )}
      {deleting && (
        <ConfirmDialog
          title="Hapus sesi ini?"
          note="Sesi akan dihapus dari riwayat dan ringkasan waktu."
          confirmLabel="Hapus sesi"
          onConfirm={removeSession}
          onClose={() => setDeleting(null)}
        />
      )}
    </>
  );
}
