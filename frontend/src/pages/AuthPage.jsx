import { useState } from "react";
import { useAuth } from "../context/AuthContext.jsx";
import Field from "../components/Field.jsx";

export default function AuthPage() {
  const { login, register } = useAuth();
  const [mode, setMode] = useState("login");
  const [form, setForm] = useState({ name: "", email: "", password: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [fields, setFields] = useState({});

  const isLogin = mode === "login";
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const switchMode = (next) => {
    setMode(next);
    setError("");
    setFields({});
  };

  async function onSubmit(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setFields({});
    try {
      if (isLogin) await login(form.email, form.password);
      else await register(form.name, form.email, form.password);
    } catch (err) {
      setError(err.message);
      setFields(err.fields || {});
      setBusy(false);
    }
  }

  return (
    <div className="grid min-h-dvh place-items-center p-4 min-[561px]:p-5">
      <div className="card card-white w-full max-w-[400px] p-6 min-[561px]:p-[30px]">
        <h1 className="mb-[18px] text-[27px] font-bold tracking-[-0.03em]">OnTrack</h1>

        <div className="tabs mb-5 justify-center" role="tablist" aria-label="Masuk atau daftar">
          <button
            type="button"
            role="tab"
            id="tab-login"
            aria-selected={isLogin}
            aria-controls="panel-auth"
            className="tab"
            onClick={() => switchMode("login")}
          >
            Login
          </button>
          <button
            type="button"
            role="tab"
            id="tab-register"
            aria-selected={!isLogin}
            aria-controls="panel-auth"
            className="tab"
            onClick={() => switchMode("register")}
          >
            Registrasi
          </button>
        </div>

        <form id="panel-auth" role="tabpanel" aria-labelledby={isLogin ? "tab-login" : "tab-register"} onSubmit={onSubmit} noValidate>
          {error && !Object.keys(fields).length && (
            <p role="alert" className="mb-3.5 rounded-xl bg-alert/10 px-3 py-2 text-sm font-medium text-alert">
              {error}
            </p>
          )}

          {!isLogin && (
            <Field label="Nama" error={fields.name}>
              {(p) => <input {...p} type="text" autoComplete="name" value={form.name} onChange={set("name")} required />}
            </Field>
          )}
          <Field label="Email" error={fields.email}>
            {(p) => (
              <input
                {...p}
                type="email"
                autoComplete="email"
                placeholder="nama@email.com"
                value={form.email}
                onChange={set("email")}
                required
              />
            )}
          </Field>
          <Field label="Password" error={fields.password} hint={isLogin ? undefined : "Minimal 8 karakter."}>
            {(p) => (
              <input
                {...p}
                type="password"
                autoComplete={isLogin ? "current-password" : "new-password"}
                value={form.password}
                onChange={set("password")}
                required
              />
            )}
          </Field>

          <button type="submit" className="btn btn-dark mt-1.5 w-full" disabled={busy}>
            {busy ? "Memproses…" : isLogin ? "Masuk" : "Daftar"}
          </button>
        </form>
      </div>
    </div>
  );
}
