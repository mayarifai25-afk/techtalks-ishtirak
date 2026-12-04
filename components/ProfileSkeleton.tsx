"use client";
// components/ProfileSkeleton.tsx
import { Hero } from "./Hero";
import { useI18n } from "@/i18n/provider";

export function ProfileSkeleton() {
  const { t } = useI18n();
  return (
    <>
      <Hero title={t("pf.title")} sub={t("pf.sub")} />
      <div className="wrap">
        <div className="g g2" aria-busy="true">
          {[3, 2].map((rows, i) => (
            <div className="card" key={i}>
              <div className="sk sk-line" style={{ width: "35%", height: 18 }} />
              {Array.from({ length: rows }).map((_, k) => (
                <div key={k}>
                  <div className="sk sk-line" style={{ width: "25%" }} />
                  <div className="sk sk-input" />
                </div>
              ))}
              <div className="sk sk-btn" />
            </div>
          ))}
        </div>
      </div>
    </>
  );
}