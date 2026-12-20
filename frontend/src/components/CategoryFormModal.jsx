import { useState } from "react";
import Modal, { ModalActions } from "./Modal.jsx";
import Field from "./Field.jsx";
import { api } from "../lib/api.js";
import { PALETTE } from "../lib/format.js";
import { useToast } from "../context/ToastContext.jsx";

/** Tambah (category = null) atau ubah kategori. */
export default function CategoryFormModal({ category, onClose, onSaved }) {
  const toast = useToast();
  const [name, setName] = useState(category?.name ?? "");
  const [color, setColor] = useState(category?.color ?? PALETTE[0].value);
  const [busy, setBusy] = useState(false);
  const [fields, setFields] = useState({});

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setFields({});
    try {
      const res = category
        ? await api.put(`/categories/${category.id}`, { name, color })
        : await api.post("/categories", { name, color });
      toast.success(category ? "Kategori diperbarui." : "Kategori ditambahkan.");
      onSaved(res.data);
    } catch (err) {
      if (err.status === 422) setFields(err.fields);
      else toast.error(err.message);
      setBusy(false);
    }
  }

  return (
    <Modal title={category ? "Ubah kategori" : "Kategori baru"} onClose={onClose}>
      <form onSubmit={submit} noValidate>
        <Field label="Nama kategori" error={fields.name}>
          {(p) => (
            <input
              {...p}
              type="text"
              maxLength={60}
              placeholder="Contoh: Membaca"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          )}
        </Field>

        <fieldset className="field">
          <legend className="label mb-1.5">Warna</legend>
          <div className="flex flex-wrap gap-2.5">
            {PALETTE.map((p) => (
              <label key={p.value} className="relative cursor-pointer">
                <input
                  type="radio"
                  name="warna"
                  value={p.value}
                  checked={color === p.value}
                  onChange={() => setColor(p.value)}
                  className="peer absolute opacity-0"
                />
                <span className="sr-only">{p.name}</span>
                <span
                  aria-hidden="true"
                  className="block size-[38px] rounded-xl border-2 border-transparent peer-checked:border-ink peer-focus-visible:outline-3 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ink"
                  style={{ background: p.value }}
                />
              </label>
            ))}
          </div>
          {fields.color && (
            <span className="field-error" role="alert">
              {fields.color}
            </span>
          )}
        </fieldset>

        <ModalActions>
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Batal
          </button>
          <button type="submit" className="btn btn-dark" disabled={busy}>
            {busy ? "Menyimpan…" : "Simpan kategori"}
          </button>
        </ModalActions>
      </form>
    </Modal>
  );
}
