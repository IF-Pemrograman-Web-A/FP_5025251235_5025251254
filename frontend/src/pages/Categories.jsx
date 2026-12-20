import { useEffect, useState } from "react";
import { api } from "../lib/api.js";
import { formatShort } from "../lib/format.js";
import { useCategories } from "../context/CategoryContext.jsx";
import { useToast } from "../context/ToastContext.jsx";
import CategoryFormModal from "../components/CategoryFormModal.jsx";
import ConfirmDialog from "../components/ConfirmDialog.jsx";

export default function Categories() {
  const toast = useToast();
  const { categories, loading, reload } = useCategories();
  const [monthly, setMonthly] = useState({});
  const [form, setForm] = useState(null); // null = tertutup, {} = tambah, kategori = ubah
  const [deleting, setDeleting] = useState(null);

  // Total bulan ini per kategori, diambil dari endpoint ringkasan.
  useEffect(() => {
    let cancelled = false;
    api
      .get("/summary", { period: "month" })
      .then((res) => {
        if (cancelled) return;
        setMonthly(Object.fromEntries(res.by_category.map((c) => [c.category_id, c.total_seconds])));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [categories]);

  async function removeCategory() {
    const hasSessions = deleting.session_count > 0;
    try {
      await api.del(`/categories/${deleting.id}`, hasSessions ? { force: 1 } : undefined);
      toast.success("Kategori dihapus.");
      setDeleting(null);
      reload();
    } catch (err) {
      toast.error(err.message);
      setDeleting(null);
    }
  }

  return (
    <>
      <header className="mb-[22px] flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1>Kategori</h1>
          <p className="text-muted">Buat kategori sesuai kebutuhanmu, lengkap dengan warna.</p>
        </div>
        <button type="button" className="btn btn-dark" onClick={() => setForm({})}>
          Tambah kategori
        </button>
      </header>

      {loading ? (
        <p role="status" className="note">
          Memuat kategori…
        </p>
      ) : categories.length === 0 ? (
        <p className="note">Belum ada kategori. Tekan "Tambah kategori" untuk membuat yang pertama.</p>
      ) : (
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,220px),1fr))] gap-3 min-[561px]:gap-[18px]">
          {categories.map((c) => (
            <li key={c.id} className="card flex min-h-[140px] flex-col justify-between gap-4 min-[561px]:min-h-[170px]" style={{ background: c.color }}>
              <span
                aria-hidden="true"
                className="absolute -right-[26px] -bottom-[26px] size-24 rotate-[18deg] rounded-[30px] bg-white/35"
              />
              <div className="relative z-10">
                <h2 className="break-words">{c.name}</h2>
                <p>Total {formatShort(monthly[c.id] ?? 0)} bulan ini</p>
                <p className="text-sm">{c.session_count} sesi selesai</p>
              </div>
              <div className="relative z-10 flex gap-2">
                <button type="button" className="btn btn-dark btn-sm on-dark" onClick={() => setForm(c)} aria-label={`Ubah kategori ${c.name}`}>
                  Ubah
                </button>
                <button type="button" className="btn btn-dark btn-sm on-dark" onClick={() => setDeleting(c)} aria-label={`Hapus kategori ${c.name}`}>
                  Hapus
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {form && (
        <CategoryFormModal
          category={form.id ? form : null}
          onClose={() => setForm(null)}
          onSaved={() => {
            setForm(null);
            reload();
          }}
        />
      )}
      {deleting && (
        <ConfirmDialog
          title="Hapus kategori ini?"
          note={
            deleting.session_count > 0
              ? `Kategori "${deleting.name}" dipakai oleh ${deleting.session_count} sesi. Menghapusnya akan ikut menghapus semua sesi tersebut.`
              : `Kategori "${deleting.name}" akan dihapus.`
          }
          confirmLabel={deleting.session_count > 0 ? "Hapus kategori dan sesinya" : "Hapus kategori"}
          onConfirm={removeCategory}
          onClose={() => setDeleting(null)}
        />
      )}
    </>
  );
}
