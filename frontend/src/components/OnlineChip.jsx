import { useEffect, useState } from "react";

/** Penanda status koneksi perangkat (navigator.onLine). */
export default function OnlineChip() {
  const [online, setOnline] = useState(() => (typeof navigator === "undefined" ? true : navigator.onLine));

  useEffect(() => {
    const up = () => setOnline(true);
    const down = () => setOnline(false);
    window.addEventListener("online", up);
    window.addEventListener("offline", down);
    return () => {
      window.removeEventListener("online", up);
      window.removeEventListener("offline", down);
    };
  }, []);

  return (
    <span className="inline-flex items-center rounded-full border-[1.5px] border-ink px-3.5 py-1.5 text-[13px] font-medium" role="status">
      <span
        aria-hidden="true"
        className={`mr-2 inline-block size-2 rounded-full ${online ? "bg-moss" : "bg-alert"}`}
      />
      {online ? "Online" : "Offline"}
    </span>
  );
}
