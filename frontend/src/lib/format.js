// Helper format waktu dan durasi (zona waktu mengikuti perangkat).
const pad = (n) => String(n).padStart(2, "0");

/** 5405 -> "01:30:05" */
export function formatClock(totalSeconds) {
  const s = Math.max(0, Math.floor(totalSeconds));
  return `${pad(Math.floor(s / 3600))}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`;
}

/** 9000 -> "2j 30m", 3600 -> "1j", 50*60 -> "50m", 0 -> "0m" */
export function formatShort(totalSeconds) {
  const s = Math.max(0, Math.round(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (h && m) return `${h.toLocaleString("id-ID")}j ${m}m`;
  if (h) return `${h.toLocaleString("id-ID")}j`;
  return `${m}m`;
}

/** Date | ISO string -> "08:10" */
export function formatHM(value) {
  const d = new Date(value);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Date -> "2026-12-06" (tanggal lokal, bukan UTC) */
export function toYMD(date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function fromYMD(ymd) {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function formatDate(value) {
  return new Date(value).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" });
}

/** "Hari ini", "Kemarin", atau tanggal singkat */
export function relativeDay(value) {
  const d = new Date(value);
  const today = new Date();
  const start = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((start(today) - start(d)) / 86400000);
  if (diff === 0) return "Hari ini";
  if (diff === 1) return "Kemarin";
  return formatDate(d);
}

/** Gabungkan tanggal (YYYY-MM-DD) dan jam (HH:mm) lokal menjadi ISO UTC. */
export function localToISO(ymd, hm) {
  const [y, m, d] = ymd.split("-").map(Number);
  const [hh, mm] = hm.split(":").map(Number);
  return new Date(y, m - 1, d, hh, mm, 0).toISOString();
}

export function addDays(date, n) {
  const d = new Date(date);
  d.setDate(d.getDate() + n);
  return d;
}

export function addMonths(date, n) {
  const d = new Date(date.getFullYear(), date.getMonth() + n, 1);
  return d;
}

export function initialOf(name) {
  return (name || "?").trim().charAt(0).toUpperCase() || "?";
}

export function uuid() {
  if (globalThis.crypto?.randomUUID) return crypto.randomUUID();
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
  });
}

// Palet warna kategori dari desain.
export const PALETTE = [
  { value: "#f6d94c", name: "Kuning" },
  { value: "#a3b46d", name: "Hijau" },
  { value: "#f3b3d1", name: "Merah muda" },
  { value: "#aebcf2", name: "Biru" },
  { value: "#f0a070", name: "Oranye" },
  { value: "#b9a0e0", name: "Ungu" },
];
