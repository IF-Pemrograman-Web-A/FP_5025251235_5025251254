// Klien REST API. Semua panggilan ke backend PHP lewat sini.
//
// Offline: respons GET yang berhasil disalin ke IndexedDB. Jika jaringan gagal,
// salinan terakhir dikembalikan supaya halaman tetap terbuka. Perubahan data
// (POST/PUT/DELETE) tidak pernah dipalsukan: gagal dengan ApiError status 0, dan
// pemanggil yang mendukung offline (timer, tambah sesi) memakai outbox sendiri.
import { cache } from "./idb.js";

const BASE = (import.meta.env.VITE_API_URL || "/api").replace(/\/$/, "");
const TOKEN_KEY = "ontrack_token";

export const tokenStore = {
  get() {
    try {
      return localStorage.getItem(TOKEN_KEY);
    } catch {
      return null;
    }
  },
  set(token) {
    try {
      localStorage.setItem(TOKEN_KEY, token);
    } catch {
      /* storage diblokir: login hanya bertahan selama tab terbuka */
    }
  },
  clear() {
    try {
      localStorage.removeItem(TOKEN_KEY);
    } catch {
      /* abaikan */
    }
  },
};

export class ApiError extends Error {
  constructor(status, message, fields = {}) {
    super(message);
    this.status = status;
    this.fields = fields;
  }
}

let onUnauthorized = () => {};
export function setUnauthorizedHandler(fn) {
  onUnauthorized = fn;
}

/** Waktu tunggu GET sebelum dianggap offline dan memakai salinan tersimpan. */
const GET_TIMEOUT_MS = 8000;

function buildUrl(path, query) {
  let url = BASE + path;
  if (query) {
    const qs = new URLSearchParams(
      Object.entries(query).filter(([, v]) => v !== undefined && v !== null && v !== ""),
    ).toString();
    if (qs) url += "?" + qs;
  }
  return url;
}

/** Simpan data sebagai "respons GET terakhir" untuk path ini (mis. setelah login atau stop offline). */
export function primeCache(path, data, query) {
  return cache.put(buildUrl(path, query), data);
}

async function request(method, path, { body, query, form, fresh } = {}) {
  const url = buildUrl(path, query);

  const headers = {};
  const token = tokenStore.get();
  if (token) headers.Authorization = `Bearer ${token}`;

  let payload;
  if (form) {
    payload = form; // browser mengatur Content-Type multipart sendiri
  } else if (body !== undefined) {
    headers["Content-Type"] = "application/json";
    payload = JSON.stringify(body);
  }

  let res;
  try {
    const signal =
      method === "GET" && typeof AbortSignal !== "undefined" && AbortSignal.timeout
        ? AbortSignal.timeout(GET_TIMEOUT_MS)
        : undefined;
    res = await fetch(url, { method, headers, body: payload, signal });
  } catch {
    if (method === "GET" && !fresh) {
      const saved = await cache.get(url);
      if (saved) return saved.data;
    }
    throw new ApiError(
      0,
      method === "GET"
        ? "Kamu sedang offline dan data ini belum tersimpan di perangkat."
        : "Tidak dapat terhubung ke server. Fitur ini membutuhkan koneksi internet.",
    );
  }

  if (res.status === 204) return null;

  let data = null;
  try {
    data = await res.json();
  } catch {
    /* respons bukan JSON */
  }

  if (!res.ok) {
    if (res.status === 401 && token && !path.startsWith("/auth/login")) onUnauthorized();
    throw new ApiError(res.status, data?.error?.message || "Terjadi kesalahan pada server.", data?.error?.fields || {});
  }
  if (method === "GET" && data !== null) cache.put(url, data);
  return data;
}

export const api = {
  /** opsi.fresh = true: jangan pakai salinan offline (dipakai proses sinkronisasi). */
  get: (path, query, opsi) => request("GET", path, { query, fresh: opsi?.fresh }),
  post: (path, body) => request("POST", path, { body }),
  put: (path, body) => request("PUT", path, { body }),
  del: (path, query) => request("DELETE", path, { query }),
  upload: (path, form) => request("POST", path, { form }),
};
