import { PageSkeleton } from "@/components/admin/PageSkeleton";

export default function Loading() {
  return <PageSkeleton titleKey="cust.title" subKey="cust.sub" cards={0} cols={7} />;
}
