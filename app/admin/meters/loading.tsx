import { PageSkeleton } from "@/components/admin/PageSkeleton";

export default function Loading() {
  return <PageSkeleton titleKey="mt.title" subKey="mt.sub" cards={0} cols={7} />;
}
