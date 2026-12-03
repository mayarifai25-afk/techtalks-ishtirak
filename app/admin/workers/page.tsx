import { Suspense } from "react";
import { WorkersView } from "@/components/WorkersView";

export default function WorkersPage() {
  return (
    <Suspense fallback={null}>
      <WorkersView />
    </Suspense>
  );
}
