import { useRef, useState } from "react";
import { api } from "../lib/api.js";
import { initialOf } from "../lib/format.js";
import { useAuth } from "../context/AuthContext.jsx";
import { useToast } from "../context/ToastContext.jsx";
import Field from "../components/Field.jsx";

const MAX_BYTES = 2 * 1024 * 1024;
const TYPES = ["image/jpeg", "image/png", "image/webp"];

export default function Profile() {
  const { user, setUser } = useAuth();
  const toast = useToast();
  const fileRef = useRef(null);

  const [form, setForm] = useState({ name: user.name, email: user.email, password: "" });
  const [fields, setFields] = useState({});
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [avatarError, setAvatarError] = useState("");

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  async function save(e) {
    e.preventDefault();
    setSaving(true);
    setFields({});
    try {
      const res = await api.put("/auth/me", form);
      setUser(res.user);
      setForm((f) => ({ ...f, name: res.user.name, email: res.user.email, password: "" }));
      toast.success("Profil diperbarui.");
    } catch (err) {
      if (err.status === 422) setFields(err.fields);
      else toast.error(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function onPickFile(e) {
    const file = e.target.files?.[0];
    e.target.value = ""; // izinkan memilih file yang sama lagi
    if (!file) return;

    // Validasi di sisi klien; server tetap memeriksa ulang.
    if (!TYPES.includes(file.type)) {
      setAvatarError("Format harus JPG, PNG, atau WebP.");
      return;
    }
    if (file.size > MAX_BYTES) {
      setAvatarError("Ukuran file maksimal 2 MB.");
      return;
    }

    setAvatarError("");
    setUploading(true);
    try {
      const body = new FormData();
      body.append("avatar", file);
      const res = await api.upload("/auth/avatar", body);
      setUser(res.user);
      toast.success("Foto profil diperbarui.");
    } catch (err) {
      setAvatarError(err.fields?.avatar || err.message);
    } finally {
      setUploading(false);
    }
  }

  async function removeAvatar() {
    setUploading(true);
    try {
      const res = await api.del("/auth/avatar");
      setUser(res.user);
      toast.success("Foto profil dihapus.");
    } catch (err) {
      toast.error(err.message);
    } finally {
      setUploading(false);
    }
  }

  return (
    <>
      <header className="mb-[22px]">
        <h1>Profil</h1>
        <p className="text-muted">Data akun dan foto profilmu.</p>
      </header>

      <div className="grid items-start gap-[18px] min-[821px]:grid-cols-[320px_1fr]">
        <section className="card bg-rose" aria-labelledby="foto-judul">
          <h2 id="foto-judul" className="sr-only">
            Foto profil
          </h2>
          {user.avatar_url ? (
            <img
              src={user.avatar_url}
              alt={`Foto profil ${user.name}`}
              className="mb-[18px] size-[110px] rounded-full border-2 border-ink bg-paper object-cover"
            />
          ) : (
            <div
              role="img"
              aria-label={`Foto profil belum diatur, inisial ${initialOf(user.name)}`}
              className="mb-[18px] grid size-[110px] place-items-center rounded-full bg-ink text-[44px] font-semibold text-white"
            >
              {initialOf(user.name)}
            </div>
          )}

          <input
            ref={fileRef}
            id="foto"
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="sr-only"
            onChange={onPickFile}
            aria-describedby="foto-note foto-error"
            tabIndex={-1}
          />
          <div className="mb-3 flex flex-wrap gap-2">
            <button type="button" className="btn btn-dark btn-sm on-dark" onClick={() => fileRef.current?.click()} disabled={uploading}>
              {uploading ? "Mengunggah…" : user.avatar_url ? "Ganti foto" : "Unggah foto"}
            </button>
            {user.avatar_url && (
              <button type="button" className="btn btn-ghost btn-sm" onClick={removeAvatar} disabled={uploading}>
                Hapus foto
              </button>
            )}
          </div>
          <p id="foto-note" className="note text-ink/80!">
            Format JPG, PNG, atau WEBP. Ukuran maksimal 2 MB.
          </p>
          <p id="foto-error" role="alert" className="mt-2 text-sm font-medium text-alert">
            {avatarError}
          </p>
        </section>

        <form onSubmit={save} noValidate className="card card-white" aria-label="Data akun">
          <Field label="Nama" error={fields.name}>
            {(p) => <input {...p} type="text" autoComplete="name" value={form.name} onChange={set("name")} />}
          </Field>
          <Field label="Email" error={fields.email}>
            {(p) => <input {...p} type="email" autoComplete="email" value={form.email} onChange={set("email")} />}
          </Field>
          <Field label="Password baru" error={fields.password} hint="Kosongkan jika tidak diubah. Minimal 8 karakter.">
            {(p) => (
              <input {...p} type="password" autoComplete="new-password" value={form.password} onChange={set("password")} />
            )}
          </Field>
          <button type="submit" className="btn btn-dark" disabled={saving}>
            {saving ? "Menyimpan…" : "Simpan perubahan"}
          </button>
        </form>
      </div>
    </>
  );
}
