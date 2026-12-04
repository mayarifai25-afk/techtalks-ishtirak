import { connection } from "next/server";
import { CalendarDays } from "lucide-react";

export default async function TodayDate() {
  await connection(); // هالجزء بيتحسب مع كل طلب

  const today = new Date().toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  });

  return (
    <span className="cx-date">
      <CalendarDays size={16} />
      {today}
    </span>
  );
}