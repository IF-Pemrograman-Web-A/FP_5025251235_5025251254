import { useEffect, useState } from "react";
import { api } from "../lib/api.js";
import { addDays, addMonths, formatDate, formatShort, toYMD } from "../lib/format.js";
import { useOffline } from "../context/OfflineContext.jsx";

const PERIODS = [
  { id: "day", label: "Harian" },
  { id: "week", label: "Mingguan" },
  { id: "month", label: "Bulanan" },
  { id: "year", label: "Tahunan" },
];

function donutBackground(items, total) {
  if (!total) return "#e3dac6";
  let acc = 0;
  const stops = items.map((c) => {
    const from = acc;
    acc += (c.total_seconds / total) * 100;
    return `${c.color} ${from.toFixed(2)}% ${acc.toFixed(2)}%`;
  });
  return `conic-gradient(${stops.join(", ")})`;
}

export default function SummaryCard({ refreshKey }) {
  const { pendingCount, dataVersion } = useOffline();
  const [period, setPeriod] = useState("day");
  const [anchor, setAnchor] = useState(() => new Date());
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError("");
    api
      .get("/summary", { period, date: toYMD(anchor) })
      .then((res) => !cancelled && setData(res))
      .catch((err) => !cancelled && setError(err.message))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [period, anchor, refreshKey, dataVersion]);

  const changePeriod = (id) => {
    setPeriod(id);
    setAnchor(new Date());
  };

  const shift = (dir) =>
    setAnchor((a) => {
      if (period === "day") return addDays(a, dir);
      if (period === "week") return addDays(a, 7 * dir);
      if (period === "month") return addMonths(a, dir);
      return new Date(a.getFullYear() + dir, 0, 1);
    });

  const isCurrent = data ? data.range.end >= toYMD(new Date()) : true;
  const rangeLabel = data
    ? data.range.start === data.range.end
      ? formatDate(data.range.start)
      : `${formatDate(data.range.start)} – ${formatDate(data.range.end)}`
    : "";
  const total = data?.total_seconds ?? 0;

  return (
    <section className="card bg-sand" aria-labelledby="ringkasan-judul">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 id="ringkasan-judul">Ringkasan waktu</h2>
        <div className="tabs max-[560px]:w-full" role="group" aria-label="Periode ringkasan">
          {PERIODS.map((p) => (
            <button
              key={p.id}
              type="button"
              className="tab max-[560px]:flex-1 max-[560px]:px-1 max-[560px]:text-xs"
              aria-pressed={period === p.id}
              onClick={() => changePeriod(p.id)}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => shift(-1)} aria-label="Periode sebelumnya">
            ‹
          </button>
          <span className="min-w-[8rem] text-center text-sm font-medium" aria-live="polite">
            {rangeLabel}
          </span>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => shift(1)}
            disabled={isCurrent}
            aria-label="Periode berikutnya"
          >
            ›
          </button>
        </div>
        {data && (
          <span className="note">
            {data.session_count} sesi · periode lalu {formatShort(data.previous_total_seconds)}
          </span>
        )}
      </div>

      {error ? (
        <p role="alert" className="text-sm font-medium text-alert">
          {error}
        </p>
      ) : loading && !data ? (
        <p role="status" className="note">
          Memuat ringkasan…
        </p>
      ) : (
        <div className={`grid items-center gap-[26px] min-[821px]:grid-cols-[170px_1fr] max-[820px]:justify-items-center ${loading ? "opacity-60" : ""}`}>
          <div
            className="donut-hole relative grid size-[170px] place-items-center rounded-full"
            style={{ background: donutBackground(data.by_category, total) }}
            role="img"
            aria-label={`Total waktu ${formatShort(total)}`}
          >
            <b className="relative text-[19px] font-semibold">{formatShort(total)}</b>
          </div>

          {data.by_category.length === 0 ? (
            <p className="note">Belum ada sesi di periode ini. Tekan Start untuk mulai mencatat.</p>
          ) : (
            <ul className="grid w-full gap-3">
              {data.by_category.map((c) => (
                <li key={c.category_id} className="grid grid-cols-[80px_1fr_64px] items-center gap-3">
                  <span className="truncate" title={c.name}>
                    {c.name}
                  </span>
                  <i className="relative h-3 overflow-hidden rounded-full bg-black/10" aria-hidden="true">
                    <span
                      className="absolute inset-y-0 left-0 rounded-full border-r-2 border-ink"
                      style={{ width: `${Math.max(2, (c.total_seconds / total) * 100)}%`, background: c.color }}
                    />
                  </i>
                  <b className="text-right font-semibold">{formatShort(c.total_seconds)}</b>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      {pendingCount > 0 && (
        <p className="note mt-3" role="status">
          {pendingCount} sesi yang dibuat offline belum termasuk dalam ringkasan sampai tersinkronkan.
        </p>
      )}
    </section>
  );
}
