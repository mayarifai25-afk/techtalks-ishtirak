// app/admin/workers/page.tsx
import { Suspense } from "react";
import { WorkersSkeleton } from "@/components/WorkersSkeleton";
import { WorkersView } from "@/components/WorkersView";

export default function WorkersPage() {
  return (
    <Suspense fallback={<WorkersSkeleton />}>
      <WorkersView />
    </Suspense>
  );
}