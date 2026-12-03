import type { ReactNode } from "react";

// Charts ported from the design (plain SVG, no chart library).
export function Bars({ data, labels, color, prefix = "" }: { data: number[]; labels: string[]; color: string; prefix?: string }) {
  const m = Math.max(...data);
  return (
    <svg viewBox="0 0 400 170" width="100%" role="img">
      {data.map((v, i) => {
        const h = (v / m) * 120;
        return (
          <g key={i}>
            <rect x={20 + i * 62} y={140 - h} width={38} height={h} rx={6} fill={color} />
            <text x={39 + i * 62} y={134 - h} textAnchor="middle">{prefix}{v}</text>
            <text x={39 + i * 62} y={158} textAnchor="middle">{labels[i]}</text>
          </g>
        );
      })}
      <path d="M10 140H395" stroke="#cbd5e1" />
    </svg>
  );
}

export function Line({ data, labels, color }: { data: number[]; labels: string[]; color: string }) {
  const m = Math.max(...data), n = Math.min(...data);
  const pts = data.map((v, i) => [30 + i * 68, 130 - ((v - n) / (m - n || 1)) * 100]);
  const path = "M" + pts.map((p) => p.join(",")).join("L");
  return (
    <svg viewBox="0 0 400 170" width="100%" role="img">
      <path d={`${path}L${pts[pts.length - 1][0]},140L30,140Z`} fill={color + "22"} />
      <path d={path} fill="none" stroke={color} strokeWidth={3} />
      {pts.map((p, i) => (
        <g key={i}>
          <circle cx={p[0]} cy={p[1]} r={4} fill={color} />
          <text x={p[0]} y={158} textAnchor="middle">{labels[i]}</text>
        </g>
      ))}
    </svg>
  );
}

export function Donut({ items }: { items: { label: ReactNode; value: number; color: string }[] }) {
  const total = items.reduce((s, x) => s + x.value, 0);
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 18, flexWrap: "wrap" }}>
      <svg viewBox="0 0 42 42" width={150} style={{ transform: "rotate(-90deg)" }} role="img">
        {items.map((x, i) => {
          const f = (x.value / total) * 100;
          const before = (items.slice(0, i).reduce((sum, y) => sum + y.value, 0) / total) * 100;
          return <circle key={i} r={15.9} cx={21} cy={21} fill="none" stroke={x.color} strokeWidth={6} strokeDasharray={`${f} ${100 - f}`} strokeDashoffset={-before} />;
        })}
      </svg>
      <div>
        {items.map((x, i) => (
          <div className="lg" style={{ margin: "6px 0" }} key={i}>
            <span><i style={{ background: x.color }} />{x.label}: <b style={{ color: "var(--tx)" }}>{x.value}</b></span>
          </div>
        ))}
      </div>
    </div>
  );
}
