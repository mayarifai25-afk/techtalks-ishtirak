"use client";
// components/WorkersSkeleton.tsx
import { Hero } from "./Hero";
import { useI18n } from "@/i18n/provider";

export function WorkersSkeleton() {
  const { t } = useI18n();
  return (
    <>
      <Hero title={t("wk.title")} sub={t("wk.sub")} />
      <div className="wrap">
        <div className="card" aria-busy="true">
          <div className="sk" style={{ height: 42, marginBottom: 16, maxWidth: 420 }} />
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="sk" style={{ height: 52, marginBottom: 10 }} />
          ))}
        </div>
      </div>
    </>
  );
}