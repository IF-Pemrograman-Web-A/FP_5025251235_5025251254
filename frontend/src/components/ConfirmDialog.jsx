import { useState } from "react";
import Modal, { ModalActions } from "./Modal.jsx";

/** Dialog konfirmasi untuk aksi yang menghapus data. */
export default function ConfirmDialog({ title, note, confirmLabel, onConfirm, onClose }) {
  const [busy, setBusy] = useState(false);

  async function confirm() {
    setBusy(true);
    try {
      await onConfirm();
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title={title} onClose={onClose} labelledNote={note}>
      <ModalActions>
        <button type="button" className="btn btn-ghost" onClick={onClose}>
          Batal
        </button>
        <button type="button" className="btn btn-danger" onClick={confirm} disabled={busy}>
          {busy ? "Menghapus…" : confirmLabel}
        </button>
      </ModalActions>
    </Modal>
  );
}
