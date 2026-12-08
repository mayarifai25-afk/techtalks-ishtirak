import "server-only";
import {
  and,
  asc,
  count,
  desc,
  eq,
  ilike,
  lt,
  or,
  sql,
  type SQL,
} from "drizzle-orm";
import { ApiError } from "./api";
import { db } from "./db";
import { customers } from "@/db/customer-table";
import { compareReadings } from "./billing-domain";
import { generateBillForApprovedReading } from "./billing";
import {
  meterReadings,
  meters,
  users,
} from "@/db/schema";
import {
  assessReading,
  calculateConsumption,
  CONSUMPTION_REFERENCE_STATUSES,
  hasValidReadingPhotoSignature,
  isConsumptionReferenceStatus,
} from "./reading-domain";
import type {
  meterCreateSchema,
  readingCreateSchema,
  readingListQuery,
  readingReviewSchema,
} from "./validation";
import type { z } from "zod";

type ReadingQuery = z.infer<typeof readingListQuery>;
type ReadingInput = z.infer<typeof readingCreateSchema>;
type MeterInput = z.infer<typeof meterCreateSchema>;
type ReviewInput = z.infer<typeof readingReviewSchema>;
type ReadingSubmission = ReadingInput & {
  photoData: Uint8Array;
  photoMime: string;
};

const escapeLike = (value: string) => value.replace(/[\\%_]/g, "\\$&");

function isUniqueViolation(error: unknown): boolean {
  let current: unknown = error;
  for (let depth = 0; depth < 4 && current; depth += 1) {
    if (
      typeof current === "object" &&
      "code" in current &&
      current.code === "23505"
    ) {
      return true;
    }
    current =
      typeof current === "object" && "cause" in current
        ? current.cause
        : undefined;
  }
  return false;
}

function previousApprovedReadingSql() {
  return sql<string | null>`(
    SELECT prior.reading_value
    FROM meter_readings AS prior
    WHERE prior.meter_id = ${meterReadings.meterId}
      AND prior.status = 'APPROVED'
      AND prior.reading_date < ${meterReadings.readingDate}
    ORDER BY prior.reading_date DESC, prior.created_at DESC
    LIMIT 1
  )`;
}

function previousApprovedReadingDateSql() {
  return sql<string | null>`(
    SELECT prior.reading_date
    FROM meter_readings AS prior
    WHERE prior.meter_id = ${meterReadings.meterId}
      AND prior.status = 'APPROVED'
      AND prior.reading_date < ${meterReadings.readingDate}
    ORDER BY prior.reading_date DESC, prior.created_at DESC
    LIMIT 1
  )`;
}

function readingConditions(query: ReadingQuery): SQL[] {
  const conditions: SQL[] = [];
  if (query.search) {
    const pattern = `%${escapeLike(query.search)}%`;
    conditions.push(
      or(
        ilike(customers.fullName, pattern),
        ilike(meters.meterNumber, pattern),
        sql`${meters.id}::text ILIKE ${pattern}`,
      )!,
    );
  }
  if (query.status) conditions.push(eq(meterReadings.status, query.status));
  if (query.submittedBy) conditions.push(eq(users.role, query.submittedBy));
  return conditions;
}

export async function listReadings(query: ReadingQuery) {
  const conditions = readingConditions(query);
  const where = conditions.length ? and(...conditions) : undefined;
  const sortColumns = {
    date: meterReadings.readingDate,
    customer: customers.fullName,
    meter: meters.meterNumber,
    value: meterReadings.readingValue,
    status: meterReadings.status,
    submitter: users.fullName,
  };
  const sortColumn = sortColumns[query.sortBy];
  const primarySort =
    query.sortOrder === "asc" ? asc(sortColumn) : desc(sortColumn);

  const [
    [{ total }],
    [totalCount],
    [acceptedCount],
    [pendingCount],
    [rejectedCount],
    items,
    customerOptions,
    meterOptions,
  ] = await Promise.all([
    db
      .select({ total: count() })
      .from(meterReadings)
      .innerJoin(meters, eq(meters.id, meterReadings.meterId))
      .innerJoin(customers, eq(customers.id, meters.customerId))
      .innerJoin(users, eq(users.id, meterReadings.submittedBy))
      .where(where),
    db.select({ count: count() }).from(meterReadings),
    db
      .select({ count: count() })
      .from(meterReadings)
      .where(eq(meterReadings.status, "ACCEPTED")),
    db
      .select({ count: count() })
      .from(meterReadings)
      .where(eq(meterReadings.status, "FLAGGED")),
    db
      .select({ count: count() })
      .from(meterReadings)
      .where(eq(meterReadings.status, "REJECTED")),
    db
      .select({
        id: meterReadings.id,
        readingDate: meterReadings.readingDate,
        customerName: customers.fullName,
        meterNumber: meters.meterNumber,
        meterId: meters.id,
        readingValue: meterReadings.readingValue,
        previousApprovedValue: previousApprovedReadingSql(),
        previousApprovedDate: previousApprovedReadingDateSql(),
        submittedByName: users.fullName,
        submittedByRole: users.role,
        status: meterReadings.status,
        reviewReason: meterReadings.reviewReason,
        createdAt: meterReadings.createdAt,
      })
      .from(meterReadings)
      .innerJoin(meters, eq(meters.id, meterReadings.meterId))
      .innerJoin(customers, eq(customers.id, meters.customerId))
      .innerJoin(users, eq(users.id, meterReadings.submittedBy))
      .where(where)
      .orderBy(primarySort, desc(meterReadings.createdAt))
      .limit(query.pageSize)
      .offset((query.page - 1) * query.pageSize),
    db
      .select({
        id: customers.id,
        fullName: customers.fullName,
      })
      .from(customers)
      .orderBy(asc(customers.fullName)),
    db
      .select({
        id: meters.id,
        meterNumber: meters.meterNumber,
        customerId: meters.customerId,
        customerName: customers.fullName,
      })
      .from(meters)
      .innerJoin(customers, eq(customers.id, meters.customerId))
      .orderBy(asc(meters.meterNumber)),
  ]);

  return {
    items: items.map((item) => ({
      ...item,
      consumption:
        isConsumptionReferenceStatus(item.status)
          ? calculateConsumption(item.readingValue, item.previousApprovedValue)
          : null,
    })),
    total,
    page: query.page,
    pageSize: query.pageSize,
    stats: {
      total: totalCount.count,
      accepted: acceptedCount.count,
      pending: pendingCount.count,
      rejected: rejectedCount.count,
    },
    customers: customerOptions,
    meters: meterOptions,
  };
}

export async function createMeter(input: MeterInput) {
  const [customer] = await db
    .select({ id: customers.id })
    .from(customers)
    .where(eq(customers.id, input.customerId))
    .limit(1);
  if (!customer) throw new ApiError(404, "NOT_FOUND", "Customer not found.");

  try {
    const [meter] = await db
      .insert(meters)
      .values({
        meterNumber: input.meterNumber,
        customerId: input.customerId,
      })
      .returning({
        id: meters.id,
        meterNumber: meters.meterNumber,
        customerId: meters.customerId,
      });
    return meter;
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new ApiError(409, "METER_EXISTS", "This meter ID is already registered.");
    }
    throw error;
  }
}

export async function createReading(input: ReadingSubmission, userId: string) {
  if (!hasValidReadingPhotoSignature(input.photoData, input.photoMime)) {
    throw new ApiError(400, "INVALID_PHOTO", "The uploaded file is not a valid JPEG or PNG image.");
  }

  const readingId = await db.transaction(async (tx) => {
    const [meter] = await tx
      .select({ id: meters.id })
      .from(meters)
      .where(eq(meters.id, input.meterId))
      .for("update")
      .limit(1);
    if (!meter) throw new ApiError(404, "NOT_FOUND", "Meter not found.");

    const [sameDate] = await tx
      .select({ id: meterReadings.id })
      .from(meterReadings)
      .where(
        and(
          eq(meterReadings.meterId, meter.id),
          eq(meterReadings.readingDate, input.readingDate),
        ),
      )
      .limit(1);
    if (sameDate) {
      throw new ApiError(
        409,
        "DUPLICATE_READING",
        "A reading already exists for this meter and date.",
      );
    }

    const [previousApproved] = await tx
      .select({ readingValue: meterReadings.readingValue })
      .from(meterReadings)
      .where(
        and(
          eq(meterReadings.meterId, meter.id),
          eq(meterReadings.status, CONSUMPTION_REFERENCE_STATUSES[0]),
          lt(meterReadings.readingDate, input.readingDate),
        ),
      )
      .orderBy(desc(meterReadings.readingDate), desc(meterReadings.createdAt))
      .limit(1);

    const [duplicateValue] = await tx
      .select({ id: meterReadings.id })
      .from(meterReadings)
      .where(
        and(
          eq(meterReadings.meterId, meter.id),
          eq(meterReadings.readingValue, input.readingValue),
        ),
      )
      .limit(1);

    const assessment = assessReading(
      input.readingValue,
      previousApproved?.readingValue ?? null,
      Boolean(duplicateValue),
    );
    const [created] = await tx
      .insert(meterReadings)
      .values({
        meterId: meter.id,
        readingDate: input.readingDate,
        readingValue: input.readingValue,
        photoData: Buffer.from(input.photoData),
        photoMime: input.photoMime,
        status: assessment.status,
        reviewReason: assessment.reviewReason,
        submittedBy: userId,
      })
      .returning({ id: meterReadings.id });
    return created.id;
  });

  return getReadingDetails(readingId);
}

export async function getReadingDetails(id: string) {
  const [reading] = await db
    .select({
      id: meterReadings.id,
      readingDate: meterReadings.readingDate,
      readingValue: meterReadings.readingValue,
      previousApprovedReading: previousApprovedReadingSql(),
      previousApprovedDate: previousApprovedReadingDateSql(),
      customerName: customers.fullName,
      customerId: customers.id,
      customerPhone: customers.phone,
      customerAddress: customers.address,
      customerArea: customers.area,
      meterNumber: meters.meterNumber,
      meterId: meters.id,
      meterType: meters.meterType,
      meterStatus: meters.meterStatus,
      submittedByName: users.fullName,
      submittedByRole: users.role,
      status: meterReadings.status,
      reviewReason: meterReadings.reviewReason,
      createdAt: meterReadings.createdAt,
      reviewedAt: meterReadings.reviewedAt,
      reviewedBy: meterReadings.reviewedBy,
    })
    .from(meterReadings)
    .innerJoin(meters, eq(meters.id, meterReadings.meterId))
    .innerJoin(customers, eq(customers.id, meters.customerId))
    .innerJoin(users, eq(users.id, meterReadings.submittedBy))
    .where(eq(meterReadings.id, id))
    .limit(1);
  if (!reading) throw new ApiError(404, "NOT_FOUND", "Reading not found.");

  const [reviewer] = reading.reviewedBy
    ? await db
        .select({ fullName: users.fullName })
        .from(users)
        .where(eq(users.id, reading.reviewedBy))
        .limit(1)
    : [];
  const [history] = await Promise.all([
    db
      .select({
        id: meterReadings.id,
        readingDate: meterReadings.readingDate,
        readingValue: meterReadings.readingValue,
        status: meterReadings.status,
        submittedByName: users.fullName,
        submittedByRole: users.role,
      })
      .from(meterReadings)
      .innerJoin(users, eq(users.id, meterReadings.submittedBy))
      .where(eq(meterReadings.meterId, reading.meterId))
      .orderBy(desc(meterReadings.readingDate), desc(meterReadings.createdAt))
      .limit(20),
  ]);

  return {
    reading: {
      ...reading,
      reviewedByName: reviewer?.fullName ?? null,
      consumption:
        isConsumptionReferenceStatus(reading.status)
          ? calculateConsumption(
              reading.readingValue,
              reading.previousApprovedReading,
            )
          : null,
    },
    history,
  };
}

export async function getReadingPhoto(id: string) {
  const [photo] = await db
    .select({
      data: meterReadings.photoData,
      mime: meterReadings.photoMime,
    })
    .from(meterReadings)
    .where(eq(meterReadings.id, id))
    .limit(1);
  if (!photo) throw new ApiError(404, "NOT_FOUND", "Reading photo not found.");
  return photo;
}

export async function reviewReading(
  id: string,
  input: ReviewInput,
  adminUserId: string,
) {
  let billing: Awaited<ReturnType<typeof generateBillForApprovedReading>> | {
    generated: false;
    reason:
      | "REJECTED"
      | "LOWER_READING_FLAGGED"
      | "TARIFF_NOT_EFFECTIVE"
      | "AMBIGUOUS_ACTIVE_SUBSCRIPTION";
  };
  try {
    billing = await db.transaction(async (tx) => {
      const [reference] = await tx
        .select({ meterId: meterReadings.meterId })
        .from(meterReadings)
        .where(eq(meterReadings.id, id))
        .limit(1);
      if (!reference) {
        throw new ApiError(404, "NOT_FOUND", "Reading not found.");
      }

      const [meter] = await tx
        .select({ id: meters.id })
        .from(meters)
        .where(eq(meters.id, reference.meterId))
        .for("update")
        .limit(1);
      if (!meter) throw new ApiError(404, "NOT_FOUND", "Meter not found.");

      const [reading] = await tx
        .select({
          id: meterReadings.id,
          meterId: meterReadings.meterId,
          readingDate: meterReadings.readingDate,
          readingValue: meterReadings.readingValue,
          status: meterReadings.status,
        })
        .from(meterReadings)
        .where(eq(meterReadings.id, id))
        .for("update")
        .limit(1);
      if (!reading) throw new ApiError(404, "NOT_FOUND", "Reading not found.");

      if (input.decision === "REJECT") {
        if (reading.status !== "FLAGGED") {
          throw new ApiError(
            409,
            "READING_NOT_REVIEWABLE",
            "Only flagged readings can be rejected.",
          );
        }
        await tx
          .update(meterReadings)
          .set({
            status: "REJECTED",
            reviewedBy: adminUserId,
            reviewedAt: new Date(),
          })
          .where(eq(meterReadings.id, id));
        return { generated: false as const, reason: "REJECTED" as const };
      }

      if (reading.status !== "ACCEPTED" && reading.status !== "FLAGGED") {
        throw new ApiError(
          409,
          "READING_NOT_REVIEWABLE",
          "This reading is not available for approval.",
        );
      }

      const [previous] = await tx
        .select({
          id: meterReadings.id,
          readingValue: meterReadings.readingValue,
          status: meterReadings.status,
        })
        .from(meterReadings)
        .where(
          and(
            eq(meterReadings.meterId, reading.meterId),
            eq(meterReadings.status, "APPROVED"),
            lt(meterReadings.readingDate, reading.readingDate),
          ),
        )
        .orderBy(desc(meterReadings.readingDate), desc(meterReadings.createdAt))
        .limit(1);

      if (
        previous &&
        compareReadings(reading.readingValue, previous.readingValue) < 0
      ) {
        await tx
          .update(meterReadings)
          .set({
            status: "FLAGGED",
            reviewReason: "LOWER_THAN_PREVIOUS_ACCEPTED",
          })
          .where(eq(meterReadings.id, id));
        return {
          generated: false as const,
          reason: "LOWER_READING_FLAGGED" as const,
        };
      }

      const [approvedReading] = await tx
        .update(meterReadings)
        .set({
          status: "APPROVED",
          reviewedBy: adminUserId,
          reviewedAt: new Date(),
        })
        .where(eq(meterReadings.id, id))
        .returning({ status: meterReadings.status });

      try {
        return await generateBillForApprovedReading(tx, {
          id: reading.id,
          meterId: reading.meterId,
          readingDate: reading.readingDate,
          readingValue: reading.readingValue,
          currentStatus: approvedReading?.status ?? reading.status,
          previous: previous ?? null,
        });
      } catch (error) {
        if (
          error instanceof ApiError &&
          (error.code === "TARIFF_NOT_EFFECTIVE" ||
            error.code === "AMBIGUOUS_ACTIVE_SUBSCRIPTION")
        ) {
          return { generated: false as const, reason: error.code };
        }
        throw error;
      }
    });
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new ApiError(
        409,
        "METER_MONTH_ALREADY_BILLED",
        "A bill already exists for this meter and billing month.",
      );
    }
    throw error;
  }

  return { ...(await getReadingDetails(id)), billing };
}
