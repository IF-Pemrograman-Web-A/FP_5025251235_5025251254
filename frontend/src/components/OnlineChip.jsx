import { useOffline } from "../context/OfflineContext.jsx";

/** Penanda status koneksi perangkat. */
export default function OnlineChip() {
  const { online, pendingCount } = useOffline();

  return (
    <span className="inline-flex items-center rounded-full border-[1.5px] border-ink px-3.5 py-1.5 text-[13px] font-medium" role="status">
      <span aria-hidden="true" className={`mr-2 inline-block size-2 rounded-full ${online ? "bg-moss" : "bg-alert"}`} />
      {online ? "Online" : "Offline"}
      {pendingCount > 0 && <span className="ml-1.5 text-muted">· {pendingCount} menunggu</span>}
    </span>
  );
}
