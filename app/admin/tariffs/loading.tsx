import { PageSkeleton } from "@/components/admin/PageSkeleton";

export default function Loading() {
  return <PageSkeleton titleKey="nav.tariff" subKey="tf.sub" cards={0} cols={6} />;
}
