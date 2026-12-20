import { useEffect, useState } from "react";
import { api } from "../lib/api.js";
import { formatHM, toYMD } from "../lib/format.js";

export default function TodayCard({ refreshKey }) {
  const [rows, setRows] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    const today = toYMD(new Date());
    api
      .get("/sessions", { from: today, to: today, per_page: 100 })
      .then((res) => {
        if (cancelled) return;
        const done = res.data.filter((s) => !s.is_active).sort((a, b) => new Date(a.started_at) - new Date(b.started_at));
        setRows(done);
      })
      .catch((err) => !cancelled && setError(err.message));
    return () => {
      cancelled = true;
    };
  }, [refreshKey]);

  return (
    <section className="card bg-sand" aria-labelledby="hari-ini-judul">
      <h2 id="hari-ini-judul" className="mb-4">
        Sesi hari ini
      </h2>
      {error ? (
        <p role="alert" className="text-sm font-medium text-alert">
          {error}
        </p>
      ) : rows === null ? (
        <p role="status" className="note">
          Memuat…
        </p>
      ) : rows.length === 0 ? (
        <p className="note">Belum ada sesi selesai hari ini.</p>
      ) : (
        <ul>
          {rows.map((s) => (
            <li
              key={s.id}
              className="mb-2.5 grid grid-cols-[1fr_auto] gap-x-2.5 rounded-r-[14px] border-l-[5px] bg-paper py-2.5 pl-3.5"
              style={{ borderLeftColor: s.category_color }}
            >
              <b>{s.category_name}</b>
              <span className="row-span-2 col-start-2 row-start-1 self-center pr-3 text-[13px] text-muted">
                {formatHM(s.started_at)} - {formatHM(s.ended_at)}
              </span>
              <small className="text-muted">{s.description || "Tanpa deskripsi"}</small>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
