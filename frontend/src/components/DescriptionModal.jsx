import { useState } from "react";
import Modal, { ModalActions } from "./Modal.jsx";
import Field from "./Field.jsx";
import { api } from "../lib/api.js";
import { formatClock } from "../lib/format.js";
import { useToast } from "../context/ToastContext.jsx";

/** Muncul setiap kali sesi dihentikan. Sesi sudah tersimpan; deskripsi bersifat opsional. */
export default function DescriptionModal({ session, onClose, onSaved }) {
  const toast = useToast();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function save(e) {
    e.preventDefault();
    const description = text.trim();
    if (!description) {
      onClose();
      return;
    }
    setBusy(true);
    setError("");
    try {
      await api.put(`/sessions/${session.id}`, { description });
      toast.success("Sesi disimpan.");
      onSaved();
    } catch (err) {
      setError(err.fields?.description || err.message);
      setBusy(false);
    }
  }

  return (
    <Modal
      title="Sesi selesai"
      onClose={onClose}
      labelledNote={`${session.category_name} · ${formatClock(session.duration_seconds ?? 0)}. Durasi sudah tercatat otomatis. Tambahkan deskripsi jika perlu.`}
    >
      <form onSubmit={save} noValidate>
        <Field label="Deskripsi (opsional)" error={error}>
          {(p) => (
            <textarea
              {...p}
              rows={3}
              maxLength={255}
              placeholder="Contoh: belajar Matdis"
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
          )}
        </Field>
        <ModalActions>
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Lewati
          </button>
          <button type="submit" className="btn btn-dark" disabled={busy}>
            {busy ? "Menyimpan…" : "Simpan sesi"}
          </button>
        </ModalActions>
      </form>
    </Modal>
  );
}
