import { connection } from "next/server";
import { cookies } from "next/headers";
import { CalendarDays } from "lucide-react";

export default async function TodayDate() {
  await connection();

  const cookieStore = await cookies();
  const isArabic = cookieStore.get("ishtirak-locale")?.value === "ar";

  const today = new Date().toLocaleDateString(
    isArabic ? "ar-LB" : "en-GB",
    {
      weekday: "short",
      day: "numeric",
      month: "short",
      year: "numeric",
    }
  );

  return (
    <span className="cx-date">
      <CalendarDays size={16} />
      {today}
    </span>
  );
}