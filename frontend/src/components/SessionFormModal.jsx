import { useState } from "react";
import Modal, { ModalActions } from "./Modal.jsx";
import Field from "./Field.jsx";
import { api } from "../lib/api.js";
import { localToISO, toYMD, uuid } from "../lib/format.js";
import { useCategories } from "../context/CategoryContext.jsx";
import { useToast } from "../context/ToastContext.jsx";

/**
 * Tambah sesi manual (session = null) atau ubah kategori/deskripsi sesi yang ada.
 * Sesi manual memakai client_uuid sehingga kirim ulang tidak menggandakan data.
 */
export default function SessionFormModal({ session, onClose, onSaved }) {
  const edit = Boolean(session);
  const toast = useToast();
  const { categories } = useCategories();

  const [categoryId, setCategoryId] = useState(String(session?.category_id ?? categories[0]?.id ?? ""));
  const [date, setDate] = useState(toYMD(new Date()));
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [description, setDescription] = useState(session?.description ?? "");
  const [clientId] = useState(uuid);
  const [busy, setBusy] = useState(false);
  const [fields, setFields] = useState({});

  async function submit(e) {
    e.preventDefault();
    const local = {};
    if (!categoryId) local.category_id = "Pilih kategori.";
    if (!edit) {
      if (!date) local.started_at = "Tanggal wajib diisi.";
      if (!start) local.started_at = local.started_at || "Jam mulai wajib diisi.";
      if (!end) local.ended_at = "Jam selesai wajib diisi.";
    }
    if (Object.keys(local).length) {
      setFields(local);
      return;
    }

    setBusy(true);
    setFields({});
    try {
      if (edit) {
        await api.put(`/sessions/${session.id}`, { category_id: Number(categoryId), description });
        toast.success("Sesi diperbarui.");
      } else {
        await api.post("/sessions", {
          category_id: Number(categoryId),
          description,
          started_at: localToISO(date, start),
          ended_at: localToISO(date, end),
          client_uuid: clientId,
        });
        toast.success("Sesi ditambahkan.");
      }
      onSaved();
    } catch (err) {
      if (err.status === 422) setFields(err.fields);
      else toast.error(err.message);
      setBusy(false);
    }
  }

  return (
    <Modal title={edit ? "Ubah sesi" : "Tambah sesi manual"} onClose={onClose}>
      <form onSubmit={submit} noValidate>
        <Field label="Kategori" error={fields.category_id}>
          {(p) => (
            <select {...p} value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          )}
        </Field>

        {!edit && (
          <div className="grid grid-cols-[1.4fr_1fr_1fr] gap-2.5 max-[560px]:grid-cols-1">
            <Field label="Tanggal" error={fields.started_at}>
              {(p) => <input {...p} type="date" max={toYMD(new Date())} value={date} onChange={(e) => setDate(e.target.value)} />}
            </Field>
            <Field label="Mulai">
              {(p) => <input {...p} type="time" value={start} onChange={(e) => setStart(e.target.value)} />}
            </Field>
            <Field label="Selesai" error={fields.ended_at}>
              {(p) => <input {...p} type="time" value={end} onChange={(e) => setEnd(e.target.value)} />}
            </Field>
          </div>
        )}

        <Field label="Deskripsi (opsional)" error={fields.description}>
          {(p) => (
            <textarea
              {...p}
              rows={edit ? 3 : 2}
              maxLength={255}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          )}
        </Field>

        <ModalActions>
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Batal
          </button>
          <button type="submit" className="btn btn-dark" disabled={busy}>
            {busy ? "Menyimpan…" : edit ? "Simpan perubahan" : "Simpan sesi"}
          </button>
        </ModalActions>
      </form>
    </Modal>
  );
}
