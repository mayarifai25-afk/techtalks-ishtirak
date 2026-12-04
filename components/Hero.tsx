"use client";
import { useToday } from "./AdminShell";
import { Icon } from "./Icon";

export function Hero({ title, sub }: { title: string; sub: string }) {
  const today = useToday();
  return (
    <div className="hero">
      <h1>{title}</h1>
      <p>{sub}</p>
      <div className="date" suppressHydrationWarning><Icon name="cal" style={{ width: 16, color: "var(--s)" }} />{today}</div>
    </div>
  );
}
