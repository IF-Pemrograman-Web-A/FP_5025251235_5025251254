import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { api } from "../lib/api.js";
import { useToast } from "./ToastContext.jsx";
import { useOffline } from "./OfflineContext.jsx";

const CategoryContext = createContext(null);

/** Daftar kategori dipakai di dashboard, riwayat, dan halaman kategori. */
export function CategoryProvider({ children }) {
  const toast = useToast();
  const { dataVersion } = useOffline();
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);

  const reload = useCallback(async () => {
    try {
      const res = await api.get("/categories");
      setCategories(res.data);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  }, [toast]);

  // Muat ulang juga setelah sinkronisasi offline selesai (total per kategori berubah).
  useEffect(() => {
    reload();
  }, [reload, dataVersion]);

  const value = useMemo(() => ({ categories, loading, reload }), [categories, loading, reload]);
  return <CategoryContext.Provider value={value}>{children}</CategoryContext.Provider>;
}

export function useCategories() {
  return useContext(CategoryContext);
}
