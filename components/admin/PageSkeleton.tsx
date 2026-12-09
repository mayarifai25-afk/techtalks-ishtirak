"use client";
import type { Key } from "@/i18n/dict";
import { useI18n } from "@/i18n/provider";
import { Hero, Sk, TableSkeleton } from "./ui";

/** Shown by each page's loading.tsx while the route loads. */
export function PageSkeleton({ titleKey, subKey, withHero = true, cards = 0, cols = 6 }: { titleKey: Key; subKey: Key; withHero?: boolean; cards?: number; cols?: number }) {
  const { t } = useI18n();
  return (
    <>
      {withHero ? <Hero title={t(titleKey)} sub={t(subKey)} /> : null}
      <div className="wrap" aria-busy="true">
        {cards > 0 ? (
          <div className="g g4">{Array.from({ length: cards }).map((_, i) => <div className="card" key={i}><Sk w="60%" h={22} /><div style={{ height: 8 }} /><Sk w="40%" /></div>)}</div>
        ) : null}
        <div className="card"><TableSkeleton cols={cols} /></div>
      </div>
    </>
  );
}
