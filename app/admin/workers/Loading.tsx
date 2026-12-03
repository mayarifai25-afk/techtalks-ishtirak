// app/admin/workers/loading.tsx  (shown instantly while the page loads)
import { Hero } from "@/components/Hero";

export default function Loading() {
  return (
    <>
      <Hero title="…" sub="" />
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