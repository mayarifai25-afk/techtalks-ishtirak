import { and, asc, count, eq, ilike, or, sql, type SQL } from "drizzle-orm";
import { ApiError } from "./api";
import { db, schema } from "./db";
import { hashPassword } from "./password";
import type { z } from "zod";
import type { workerCreateSchema, workerListQuery, workerUpdateSchema } from "./validation";

const { users, workers } = schema;

const columns = {
  id: workers.id,
  userId: users.id,
  fullName: users.fullName,
  phone: users.phone,
  email: users.email,
  accountStatus: users.accountStatus,
  createdAt: users.createdAt,
  area: workers.area,
  jobTitle: workers.jobTitle,
  hireDate: workers.hireDate,
};

const escapeLike = (s: string) => s.replace(/[\\%_]/g, (m) => `\\${m}`);

export async function listWorkers(q: z.infer<typeof workerListQuery>) {
  const conds: SQL[] = [eq(users.role, "WORKER")];
  if (q.status) conds.push(eq(users.accountStatus, q.status));
  if (q.area) conds.push(eq(workers.area, q.area));
  if (q.search) {
    const p = `%${escapeLike(q.search)}%`;
    conds.push(or(ilike(users.fullName, p), ilike(users.phone, p), ilike(users.email, p), ilike(workers.jobTitle, p), ilike(workers.area, p))!);
  }
  const where = and(...conds);
  const [{ total }] = await db.select({ total: count() }).from(workers).innerJoin(users, eq(users.id, workers.userId)).where(where);
  const items = await db
    .select(columns)
    .from(workers)
    .innerJoin(users, eq(users.id, workers.userId))
    .where(where)
    .orderBy(asc(users.fullName), asc(workers.id))
    .limit(q.pageSize)
    .offset((q.page - 1) * q.pageSize);
  const areaRows = await db
    .selectDistinct({ area: workers.area })
    .from(workers)
    .where(sql`${workers.area} IS NOT NULL`)
    .orderBy(asc(workers.area));
  return { items, total, page: q.page, pageSize: q.pageSize, areas: areaRows.map((r) => r.area!) };
}

export async function getWorker(id: string) {
  const [row] = await db.select(columns).from(workers).innerJoin(users, eq(users.id, workers.userId)).where(and(eq(workers.id, id), eq(users.role, "WORKER")));
  if (!row) throw new ApiError(404, "NOT_FOUND", "Worker not found.");
  return row;
}

// Account + profile are created together or not at all (TDD 4.3).
export async function createWorker(input: z.infer<typeof workerCreateSchema>) {
  const passwordHash = await hashPassword(input.password);
  const id = await db.transaction(async (tx) => {
    const [u] = await tx.insert(users).values({
      fullName: input.fullName, phone: input.phone, email: input.email ?? null, passwordHash, role: "WORKER",
    }).returning({ id: users.id });
    const [w] = await tx.insert(workers).values({
      userId: u.id, area: input.area ?? null, jobTitle: input.jobTitle ?? null, hireDate: input.hireDate ?? null,
    }).returning({ id: workers.id });
    return w.id;
  });
  return getWorker(id);
}

export async function updateWorker(id: string, input: z.infer<typeof workerUpdateSchema>) {
  const current = await getWorker(id);
  const userPatch: Partial<typeof users.$inferInsert> = {};
  if (input.fullName !== undefined) userPatch.fullName = input.fullName;
  if (input.phone !== undefined) userPatch.phone = input.phone;
  if (input.email !== undefined) userPatch.email = input.email;
  if (input.accountStatus !== undefined) userPatch.accountStatus = input.accountStatus;
  if (input.password !== undefined) userPatch.passwordHash = await hashPassword(input.password);
  const workerPatch: Partial<typeof workers.$inferInsert> = {};
  if (input.area !== undefined) workerPatch.area = input.area;
  if (input.jobTitle !== undefined) workerPatch.jobTitle = input.jobTitle;
  if (input.hireDate !== undefined) workerPatch.hireDate = input.hireDate;

  await db.transaction(async (tx) => {
    if (Object.keys(userPatch).length) await tx.update(users).set(userPatch).where(eq(users.id, current.userId));
    if (Object.keys(workerPatch).length) await tx.update(workers).set(workerPatch).where(eq(workers.id, id));
  });
  return getWorker(id);
}
