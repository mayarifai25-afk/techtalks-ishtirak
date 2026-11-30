import { date, pgTable, text, uuid } from "drizzle-orm/pg-core";
import { users } from "./schema";

export const workers = pgTable("workers", {
  id: uuid("id").primaryKey(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "restrict" }),
  hireDate: date("hire_date"),
  jobTitle: text("job_title"),
});
