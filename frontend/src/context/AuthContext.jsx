import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { api, primeCache, setUnauthorizedHandler, tokenStore } from "../lib/api.js";
import { clearUserData } from "../lib/idb.js";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [booting, setBooting] = useState(() => Boolean(tokenStore.get()));

  const logout = useCallback(() => {
    tokenStore.clear();
    setUser(null);
    // Hapus salinan data akun ini dari perangkat. Antrean sesi yang belum
    // tersinkron tetap disimpan dan baru dikirim saat akun yang sama masuk lagi.
    clearUserData();
  }, []);

  // Simpan profil terakhir agar aplikasi tetap bisa dibuka (refresh) saat offline.
  useEffect(() => {
    if (user) primeCache("/auth/me", { user });
  }, [user]);

  // Token kedaluwarsa/tidak valid -> otomatis keluar.
  useEffect(() => {
    setUnauthorizedHandler(logout);
  }, [logout]);

  // Pulihkan sesi login saat halaman dibuka.
  useEffect(() => {
    if (!tokenStore.get()) return;
    let cancelled = false;
    api
      .get("/auth/me")
      .then((res) => !cancelled && setUser(res.user))
      .catch((err) => {
        // Jika server tidak terjangkau, token dibiarkan agar bisa dicoba lagi.
        if (err.status === 401) tokenStore.clear();
      })
      .finally(() => !cancelled && setBooting(false));
    return () => {
      cancelled = true;
    };
  }, []);

  const authenticate = useCallback(async (path, body) => {
    const res = await api.post(path, body);
    tokenStore.set(res.token);
    setUser(res.user);
  }, []);

  const value = useMemo(
    () => ({
      user,
      booting,
      setUser,
      logout,
      login: (email, password) => authenticate("/auth/login", { email, password }),
      register: (name, email, password) => authenticate("/auth/register", { name, email, password }),
    }),
    [user, booting, logout, authenticate],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}
