import { useOffline } from "../context/OfflineContext.jsx";

/** Pita informasi di atas konten: mode offline, antrean sinkronisasi, atau sesi yang ditolak server. */
export default function OfflineBanner() {
  const { online, pendingCount, failedCount, syncing, syncNow } = useOffline();

  if (online && pendingCount === 0 && failedCount === 0) return null;

  let message;
  if (!online) {
    message =
      pendingCount > 0
        ? `Kamu sedang offline. ${pendingCount} sesi tersimpan di perangkat dan akan dikirim otomatis saat online.`
        : "Kamu sedang offline. Timer dan sesi manual tetap bisa dipakai; datanya dikirim otomatis saat online.";
  } else if (pendingCount > 0) {
    message = `${pendingCount} sesi yang dibuat offline menunggu sinkronisasi.`;
  } else {
    message = `${failedCount} sesi gagal disinkronkan. Buka Riwayat sesi untuk melihat dan membuangnya.`;
  }

  return (
    <div
      role="status"
      className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border-[1.5px] border-ink bg-sun/60 px-5 py-4 text-base font-semibold leading-snug"
    >
      <span>{message}</span>
      {online && pendingCount > 0 && (
        <button type="button" className="btn btn-dark btn-sm" onClick={syncNow} disabled={syncing}>
          {syncing ? "Menyinkronkan…" : "Sinkronkan sekarang"}
        </button>
      )}
    </div>
  );
}
