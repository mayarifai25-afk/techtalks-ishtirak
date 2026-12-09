import { PageSkeleton } from "@/components/admin/PageSkeleton";

export default function Loading() {
  return <PageSkeleton titleKey="nav.rep" subKey="rp.sub" cards={4} cols={4} />;
}
