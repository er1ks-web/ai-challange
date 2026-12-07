"use client";

import { useEffect, useRef, useState } from "react";

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [w, setW] = useState(0);
  useEffect(() => {
    if (!ref.current) return;
    const ro = new ResizeObserver((e) => setW(e[0].contentRect.width));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

function niceMax(v: number): number {
  if (v <= 0) return 10;
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  for (const m of [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]) if (m * p >= v) return m * p;
  return 10 * p;
}

function compact(n: number): string {
  const a = Math.abs(n);
  const s = n < 0 ? "-" : "";
  const t = (x: number) => (x >= 100 ? Math.round(x).toString() : x.toFixed(1).replace(/\.0$/, ""));
  if (a >= 1e9) return `${s}${t(a / 1e9)}B`;
  if (a >= 1e6) return `${s}${t(a / 1e6)}M`;
  if (a >= 1e3) return `${s}${t(a / 1e3)}K`;
  return `${s}${Math.round(a)}`;
}
const full = (n: number) => Math.round(n).toLocaleString("en-US");

function dayLabel(day: string) {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
}

export type Series = { name: string; color: string; values: number[] };

/** Cumulative line chart: crosshair + tooltip, legend, direct end labels, table view. */
export function LineChart({ days, series, unit, height = 280 }: { days: string[]; series: Series[]; unit: string; height?: number }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const n = days.length;
  const pad = { l: 44, r: 92, t: 12, b: 28 };
  const iw = Math.max(10, width - pad.l - pad.r);
  const ih = height - pad.t - pad.b;
  const max = niceMax(Math.max(0, ...series.flatMap((s) => s.values)));
  const x = (i: number) => pad.l + (n <= 1 ? iw / 2 : (i * iw) / (n - 1));
  const y = (v: number) => pad.t + ih - (Math.max(0, v) / max) * ih;
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => f * max);
  const step = Math.max(1, Math.ceil(n / Math.max(2, Math.floor(iw / 64))));

  // Direct labels at the line ends, nudged apart if they collide.
  const ends = series.map((s) => ({ s, y: y(s.values[n - 1] ?? 0) }));
  const sorted = [...ends].sort((a, b) => a.y - b.y);
  for (let i = 1; i < sorted.length; i++) if (sorted[i].y - sorted[i - 1].y < 18) sorted[i].y = sorted[i - 1].y + 18;

  const onMove = (e: React.MouseEvent<SVGRectElement>) => {
    const rect = (e.target as SVGRectElement).getBoundingClientRect();
    const px = e.clientX - rect.left;
    const i = n <= 1 ? 0 : Math.round((px / rect.width) * (n - 1));
    setHover(Math.max(0, Math.min(n - 1, i)));
  };

  if (n === 0) return <div className="empty">No data yet. The chart fills in from day 1 of the challenge.</div>;

  return (
    <div>
      {series.length > 1 && (
        <div className="legend">
          {series.map((s) => (
            <span key={s.name}>
              <i className="swatch" style={{ background: s.color }} />
              {s.name}
            </span>
          ))}
        </div>
      )}
      <div className="chart" ref={ref}>
        {width > 0 && (
          <svg width={width} height={height} role="img" aria-label={`${unit} by day for ${series.map((s) => s.name).join(" and ")}`}>
            {ticks.map((t) => (
              <g key={t}>
                <line className={t === 0 ? "baseline" : "grid-line"} x1={pad.l} x2={pad.l + iw} y1={y(t)} y2={y(t)} />
                <text className="axis-label" x={pad.l - 8} y={y(t) + 4} textAnchor="end">{compact(t)}</text>
              </g>
            ))}
            {days.map((d, i) =>
              i % step === 0 || i === n - 1 ? (
                <text key={d} className="axis-label" x={x(i)} y={height - 8} textAnchor="middle">{dayLabel(d)}</text>
              ) : null,
            )}
            {series.map((s) => (
              <path
                key={s.name}
                d={s.values.map((v, i) => `${i ? "L" : "M"}${x(i)},${y(v)}`).join("")}
                fill="none"
                stroke={s.color}
                strokeWidth={2}
                strokeLinejoin="round"
                strokeLinecap="round"
              />
            ))}
            {ends.map(({ s }) => (
              <circle key={s.name} cx={x(n - 1)} cy={y(s.values[n - 1] ?? 0)} r={4} fill={s.color} stroke="var(--surface-1)" strokeWidth={2} />
            ))}
            {ends.map((e) => (
              <text key={e.s.name} className="end-label" x={x(n - 1) + 10} y={e.y + 4}>
                {compact(e.s.values[n - 1] ?? 0)}
              </text>
            ))}
            {hover !== null && (
              <g>
                <line className="crosshair" x1={x(hover)} x2={x(hover)} y1={pad.t} y2={pad.t + ih} />
                {series.map((s) => (
                  <circle key={s.name} cx={x(hover)} cy={y(s.values[hover] ?? 0)} r={5} fill={s.color} stroke="var(--surface-1)" strokeWidth={2} />
                ))}
              </g>
            )}
            <rect
              x={pad.l - 10}
              y={pad.t}
              width={iw + 20}
              height={ih}
              fill="transparent"
              onMouseMove={onMove}
              onMouseLeave={() => setHover(null)}
            />
          </svg>
        )}
        {hover !== null && width > 0 && (
          <div
            className="tooltip"
            style={{
              left: Math.min(width - 170, Math.max(0, x(hover) + 12)),
              top: pad.t,
            }}
          >
            <div className="tt-title">Day {hover + 1} · {dayLabel(days[hover])}</div>
            {[...series]
              .sort((a, b) => (b.values[hover] ?? 0) - (a.values[hover] ?? 0))
              .map((s) => (
                <div key={s.name} className="tt-row tnum">
                  <span><i className="swatch" style={{ background: s.color }} />{s.name}</span>
                  <span>{full(s.values[hover] ?? 0)}</span>
                </div>
              ))}
          </div>
        )}
      </div>
      <details className="table-view">
        <summary>Show as table</summary>
        <div className="table-wrap">
          <table className="table tnum">
            <thead>
              <tr>
                <th>Day</th>
                {series.map((s) => <th key={s.name}>{s.name} ({unit})</th>)}
              </tr>
            </thead>
            <tbody>
              {days.map((d, i) => (
                <tr key={d}>
                  <td>{i + 1} · {dayLabel(d)}</td>
                  {series.map((s) => <td key={s.name}>{full(s.values[i] ?? 0)}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}

/** Single-series daily bar chart with a hover tooltip per bar. */
export function BarChart({ days, values, color, unit, height = 220 }: { days: string[]; values: number[]; color: string; unit: string; height?: number }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const n = days.length;
  const pad = { l: 44, r: 8, t: 12, b: 28 };
  const iw = Math.max(10, width - pad.l - pad.r);
  const ih = height - pad.t - pad.b;
  const max = niceMax(Math.max(0, ...values));
  const slot = iw / Math.max(1, n);
  const bw = Math.max(2, Math.min(36, slot - 2));
  const y = (v: number) => pad.t + ih - (Math.max(0, v) / max) * ih;
  const ticks = [0, 0.5, 1].map((f) => f * max);
  const step = Math.max(1, Math.ceil(n / Math.max(2, Math.floor(iw / 64))));
  const base = pad.t + ih;

  if (n === 0) return <div className="empty">No data yet.</div>;

  return (
    <div>
      <div className="chart" ref={ref}>
        {width > 0 && (
          <svg width={width} height={height} role="img" aria-label={`${unit} per day`}>
            {ticks.map((t) => (
              <g key={t}>
                <line className={t === 0 ? "baseline" : "grid-line"} x1={pad.l} x2={pad.l + iw} y1={y(t)} y2={y(t)} />
                <text className="axis-label" x={pad.l - 8} y={y(t) + 4} textAnchor="end">{compact(t)}</text>
              </g>
            ))}
            {values.map((v, i) => {
              const cx = pad.l + slot * i + slot / 2;
              const x0 = cx - bw / 2;
              const top = y(v);
              const h = base - top;
              const r = Math.min(4, bw / 2, h);
              const d = h <= 0 ? "" : `M${x0},${base}V${top + r}Q${x0},${top} ${x0 + r},${top}H${x0 + bw - r}Q${x0 + bw},${top} ${x0 + bw},${top + r}V${base}Z`;
              return (
                <g key={days[i]}>
                  {d && <path d={d} fill={color} opacity={hover === null || hover === i ? 1 : 0.55} />}
                  <rect
                    x={pad.l + slot * i}
                    y={pad.t}
                    width={slot}
                    height={ih}
                    fill="transparent"
                    onMouseEnter={() => setHover(i)}
                    onMouseLeave={() => setHover(null)}
                  />
                </g>
              );
            })}
            {days.map((d, i) =>
              i % step === 0 || i === n - 1 ? (
                <text key={d} className="axis-label" x={pad.l + slot * i + slot / 2} y={height - 8} textAnchor="middle">{dayLabel(d)}</text>
              ) : null,
            )}
          </svg>
        )}
        {hover !== null && width > 0 && (
          <div
            className="tooltip"
            style={{
              left: Math.min(width - 160, Math.max(0, pad.l + slot * hover + slot / 2 + 10)),
              top: Math.max(0, y(values[hover]) - 50),
            }}
          >
            <div className="tt-title">Day {hover + 1} · {dayLabel(days[hover])}</div>
            <div className="tt-row tnum"><span>{unit}</span><span>{full(values[hover])}</span></div>
          </div>
        )}
      </div>
      <details className="table-view">
        <summary>Show as table</summary>
        <div className="table-wrap">
          <table className="table tnum">
            <thead><tr><th>Day</th><th>{unit}</th></tr></thead>
            <tbody>
              {days.map((d, i) => (
                <tr key={d}><td>{i + 1} · {dayLabel(d)}</td><td>{full(values[i])}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}
