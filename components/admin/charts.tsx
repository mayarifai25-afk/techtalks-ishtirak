"use client";
/* Small dependency-free SVG charts (same look as the design). Colors come from CSS variables. */
type Props = { labels: string[]; label: string };

const fmt = (v: number) => (v >= 1000 ? `${Math.round(v / 100) / 10}k` : String(Math.round(v * 100) / 100));

export function BarChart({ values, labels, color = "#2563EB", prefix = "", label }: Props & { values: number[]; color?: string; prefix?: string }) {
  const max = Math.max(...values, 0) || 1;
  const step = 360 / Math.max(values.length, 1);
  const w = Math.min(38, step * 0.62);
  return (
    <svg viewBox="0 0 400 170" width="100%" role="img" aria-label={label}>
      {values.map((v, i) => {
        const h = (v / max) * 120;
        const x = 20 + i * step + (step - w) / 2;
        return (
          <g key={i}>
            <rect x={x} y={140 - h} width={w} height={h} rx="6" fill={color} />
            <text x={x + w / 2} y={134 - h} textAnchor="middle">{prefix}{fmt(v)}</text>
            <text x={x + w / 2} y="158" textAnchor="middle">{labels[i]}</text>
          </g>
        );
      })}
      <path d="M10 140H395" stroke="#cbd5e1" />
    </svg>
  );
}

export function GroupedBars({ a, b, labels, colors = ["#2563EB", "#16a34a"], label }: Props & { a: number[]; b: number[]; colors?: [string, string] | string[] }) {
  const max = Math.max(...a, ...b, 0) || 1;
  const step = 360 / Math.max(a.length, 1);
  const w = Math.min(20, step * 0.34);
  return (
    <svg viewBox="0 0 400 170" width="100%" role="img" aria-label={label}>
      {a.map((v, i) => {
        const x = 20 + i * step + (step - 2 * w - 2) / 2;
        const ha = (v / max) * 120, hb = (b[i] / max) * 120;
        return (
          <g key={i}>
            <rect x={x} y={140 - ha} width={w} height={ha} rx="4" fill={colors[0]} />
            <rect x={x + w + 2} y={140 - hb} width={w} height={hb} rx="4" fill={colors[1]} />
            <text x={x + w} y="158" textAnchor="middle">{labels[i]}</text>
          </g>
        );
      })}
      <path d="M10 140H395" stroke="#cbd5e1" />
    </svg>
  );
}

export function LineChart({ values, labels, color = "#2563EB", label }: Props & { values: number[]; color?: string }) {
  if (values.length === 0) return null;
  const max = Math.max(...values), min = Math.min(...values);
  const gap = values.length > 1 ? 340 / (values.length - 1) : 0;
  const pts = values.map((v, i) => [30 + i * gap, 130 - ((v - min) / (max - min || 1)) * 100] as const);
  const line = pts.map((p) => p.join(",")).join("L");
  return (
    <svg viewBox="0 0 400 170" width="100%" role="img" aria-label={label}>
      <path d={`M${line}L${pts[pts.length - 1][0]},140L30,140Z`} fill={`${color}22`} />
      <path d={`M${line}`} fill="none" stroke={color} strokeWidth="3" />
      {pts.map((p, i) => (
        <g key={i}><circle cx={p[0]} cy={p[1]} r="4" fill={color} /><text x={p[0]} y="158" textAnchor="middle">{labels[i]}</text></g>
      ))}
    </svg>
  );
}

export function Donut({ items, label }: { items: { label: string; value: number; color: string }[]; label: string }) {
  const total = items.reduce((s, x) => s + x.value, 0);
  let offset = 0;
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 18, flexWrap: "wrap" }}>
      <svg viewBox="0 0 42 42" width="150" style={{ transform: "rotate(-90deg)" }} role="img" aria-label={label}>
        <circle r="15.9" cx="21" cy="21" fill="none" stroke="var(--line)" strokeWidth="6" />
        {total > 0 && items.map((it, i) => {
          const f = (it.value / total) * 100;
          const el = <circle key={i} r="15.9" cx="21" cy="21" fill="none" stroke={it.color} strokeWidth="6" strokeDasharray={`${f} ${100 - f}`} strokeDashoffset={-offset} />;
          offset += f;
          return el;
        })}
      </svg>
      <div>
        {items.map((it, i) => (
          <div className="lg" style={{ margin: "6px 0" }} key={i}>
            <span><i style={{ background: it.color }} />{it.label}: <b style={{ color: "var(--tx)" }}>{it.value}</b></span>
          </div>
        ))}
      </div>
    </div>
  );
}
