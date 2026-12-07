import { cookies } from "next/headers";

export default async function EmptyState({
  error,
}: {
  error: string | null;
}) {
  const cookieStore = await cookies();
  const isArabic = cookieStore.get("ishtirak-locale")?.value === "ar";

  return (
    <div className="cx-card">
      <h1>
        {error
          ? isArabic
            ? "تعذّر تحميل بياناتك"
            : "Could not load your data"
          : isArabic
            ? "لم يتم العثور على مشترك"
            : "No customer found"}
      </h1>

      <p className="cx-since">
        {error
          ? isArabic
            ? "حدثت مشكلة أثناء الاتصال بقاعدة البيانات."
            : "There was a problem connecting to the database."
          : isArabic
            ? "لا توجد بيانات للمشتركين حالياً."
            : "The customers table has no rows yet."}
      </p>

      {error && <pre className="cx-pre">{error}</pre>}
    </div>
  );
}