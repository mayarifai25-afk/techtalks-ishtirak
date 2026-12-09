import { NextRequest, NextResponse } from "next/server";
import { headers } from "next/headers";
import { desc, eq, sql, inArray, and, ne } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { db } from "@/Lib-temp/db";

import {
  customers,
  meters,
  meterReadings,
  subscriptions,
  tariffs,
  bills,
} from "@/drizzle/schema";

const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
const LARGE_JUMP_MIN = 3000;
const ALLOWED_MIME_TYPES = new Set(["image/jpeg", "image/png"]);

function isWorker(session: { user: { role?: unknown } } | null) {
  return (
    !!session &&
    String(session.user.role ?? "").trim().toUpperCase() === "WORKER"
  );
}

export async function GET() {
  try {
    const session = await auth.api.getSession({ headers: await headers() });

    if (!isWorker(session)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const allCustomers = await db
      .select({
        id: customers.id,
        fullName: customers.fullName,
        phone: customers.phone,
        area: customers.area,
      })
      .from(customers)
      .orderBy(customers.fullName);

    const allMeters = await db
      .select({
        id: meters.id,
        customerId: meters.customerId,
        meterNumber: meters.meterNumber,
        meterStatus: meters.meterStatus,
        baselineReading: meters.baselineReading,
      })
      .from(meters);

    const readingsDesc = await db
      .select({
        id: meterReadings.id,
        meterId: meterReadings.meterId,
        readingValue: meterReadings.readingValue,
        readingDate: meterReadings.readingDate,
        status: meterReadings.status,
        createdAt: meterReadings.createdAt,
      })
      .from(meterReadings)
      .orderBy(desc(meterReadings.createdAt));

    const latestByMeter = new Map<
      string,
      { readingValue: number; readingDate: string; status: string }
    >();

    for (const r of readingsDesc) {
      if (!latestByMeter.has(r.meterId)) {
        latestByMeter.set(r.meterId, {
          readingValue: Number(r.readingValue),
          readingDate: String(r.readingDate),
          status: r.status,
        });
      }
    }

    const metersByCustomer = new Map<
      string,
      Array<{
        id: string;
        meterNumber: string | null;
        meterStatus: string;
        previousReading: number;
      }>
    >();

    for (const m of allMeters) {
      const latest = latestByMeter.get(m.id);

      const prev = latest
        ? latest.readingValue
        : m.baselineReading !== null
          ? Number(m.baselineReading)
          : 0;

      const list = metersByCustomer.get(m.customerId) ?? [];

      list.push({
        id: m.id,
        meterNumber: m.meterNumber,
        meterStatus: m.meterStatus,
        previousReading: prev,
      });

      metersByCustomer.set(m.customerId, list);
    }

    const [counts] = await db
      .select({
        accepted: sql<number>`count(*) filter (where ${meterReadings.status} = 'ACCEPTED')::int`,
        approved: sql<number>`count(*) filter (where ${meterReadings.status} = 'APPROVED')::int`,
        flagged: sql<number>`count(*) filter (where ${meterReadings.status} = 'FLAGGED')::int`,
      })
      .from(meterReadings);

    const pendingReadings = allMeters.filter(
      (m) => m.meterStatus === "AWAITING_INSTALLATION"
    ).length;

    const meterMap = new Map(allMeters.map((m) => [m.id, m]));
    const customerMap = new Map(allCustomers.map((c) => [c.id, c]));

    const recentReadings = readingsDesc.slice(0, 8).map((r) => {
      const meter = meterMap.get(r.meterId);
      const customer = meter
        ? customerMap.get(meter.customerId)
        : undefined;

      return {
        id: r.id,
        customerName: customer?.fullName ?? "Customer",
        meterNumber: meter?.meterNumber ?? meter?.id.slice(0, 6) ?? "—",
        readingValue: Number(r.readingValue),
        readingDate: String(r.readingDate),
        status: r.status,
      };
    });

    return NextResponse.json({
      stats: {
        totalCustomers: allCustomers.length,
        pendingReadings,
        completedReadings:
          (counts?.accepted ?? 0) + (counts?.approved ?? 0),
        readingsToVerify: counts?.flagged ?? 0,
      },
      customers: allCustomers.map((c) => ({
        ...c,
        meters: metersByCustomer.get(c.id) ?? [],
      })),
      recentReadings,
    });
  } catch (err) {
    console.error("GET /api/worker/meter-readings error:", err);

    return NextResponse.json(
      { error: "Failed to load meter readings" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await auth.api.getSession({ headers: await headers() });

    if (!session || !isWorker(session)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const formData = await req.formData();

    const meterId = String(formData.get("meterId") ?? "").trim();
    const rawValue = String(formData.get("readingValue") ?? "").trim();
    const readingValue = Number(rawValue);

    const readingDate =
      String(formData.get("readingDate") ?? "").trim() ||
      new Date().toISOString().slice(0, 10);

    const photo = formData.get("photo");

    if (!meterId) {
      return NextResponse.json(
        { error: "Meter is required" },
        { status: 400 }
      );
    }

    if (
      rawValue === "" ||
      !Number.isFinite(readingValue) ||
      readingValue < 0
    ) {
      return NextResponse.json(
        { error: "Reading must be 0 or greater" },
        { status: 400 }
      );
    }

    if (!(photo instanceof File) || photo.size === 0) {
      return NextResponse.json(
        { error: "Meter photo (JPG or PNG) is required" },
        { status: 400 }
      );
    }

    if (!ALLOWED_MIME_TYPES.has(photo.type)) {
      return NextResponse.json(
        { error: "Only JPG and PNG images are supported" },
        { status: 400 }
      );
    }

    if (photo.size > MAX_PHOTO_BYTES) {
      return NextResponse.json(
        { error: "Photo must be 5 MB or smaller" },
        { status: 400 }
      );
    }

    const [meter] = await db
      .select({
        id: meters.id,
        baselineReading: meters.baselineReading,
      })
      .from(meters)
      .where(eq(meters.id, meterId))
      .limit(1);

    if (!meter) {
      return NextResponse.json(
        { error: "Meter not found" },
        { status: 404 }
      );
    }
const monthStart = `${readingDate.slice(0, 7)}-01`;
const [existingBill] = await db
  .select({ id: bills.id })
  .from(bills)
  .innerJoin(subscriptions, eq(bills.subscriptionId, subscriptions.id))
  .where(
    and(
      eq(subscriptions.meterId, meterId),
      eq(bills.billingPeriod, monthStart)
    )
  )
  .limit(1);

if (existingBill) {
  return NextResponse.json(
    { error: "This meter already has a bill for this month." },
    { status: 409 }
  );
}
    const [prevReadingRow] = await db
      .select({
        readingValue: meterReadings.readingValue,
      })
      .from(meterReadings)
      .where(eq(meterReadings.meterId, meterId))
      .orderBy(desc(meterReadings.createdAt))
      .limit(1);

    const prevReading = prevReadingRow
      ? Number(prevReadingRow.readingValue)
      : meter.baselineReading !== null
        ? Number(meter.baselineReading)
        : 0;

    let flagReason: string | null = null;

    if (readingValue < prevReading) {
      flagReason = "lower_than_previous";
    } else if (prevReading > 0 && readingValue === prevReading) {
      flagReason = "same_as_previous";
    } else if (
      prevReading > 0 &&
      readingValue - prevReading > Math.max(LARGE_JUMP_MIN, prevReading)
    ) {
      flagReason = "unusual_jump";
    }

    const status = flagReason ? "FLAGGED" : "ACCEPTED";
    const photoBuffer = Buffer.from(await photo.arrayBuffer());

    const [created] = await db
      .insert(meterReadings)
      .values({
        meterId,
        readingValue: readingValue.toFixed(2),
        readingDate,
        photoData: photoBuffer,
        photoMime: photo.type,
        status,
        submittedBy: session.user.id,
      })
      .returning({
        id: meterReadings.id,
        meterId: meterReadings.meterId,
        readingValue: meterReadings.readingValue,
        readingDate: meterReadings.readingDate,
        status: meterReadings.status,
      });

    console.log("METER READING SAVED:", {
      readingId: created.id,
      meterId,
      status: created.status,
      flagReason,
    });

    // لا ننشئ فاتورة إلا للقراءة المقبولة أو المعتمدة.
    if (
      created.status === "ACCEPTED" ||
      created.status === "APPROVED"
    ) {
      try {
        const [subscription] = await db
          .select({
            id: subscriptions.id,
            tariffId: subscriptions.tariffId,
          })
          .from(subscriptions)
          .where(eq(subscriptions.meterId, meterId))
          .limit(1);

        if (!subscription) {
          console.error("BILL NOT CREATED: No subscription for meter:", meterId);
        } else {
          const [tariff] = await db
            .select({
              pricePerKwh: tariffs.pricePerKwh,
              fixedFee: tariffs.fixedFee,
            })
            .from(tariffs)
            .where(eq(tariffs.id, subscription.tariffId))
            .limit(1);

          if (!tariff) {
            console.error(
              "BILL NOT CREATED: No tariff for subscription:",
              subscription.id
            );
          } else {
            const [previousAcceptedReading] = await db
              .select({
                id: meterReadings.id,
                readingValue: meterReadings.readingValue,
              })
              .from(meterReadings)
              .where(
                and(
                  eq(meterReadings.meterId, meterId),
                  ne(meterReadings.id, created.id),
                  inArray(meterReadings.status, ["ACCEPTED", "APPROVED"])
                )
              )
              .orderBy(desc(meterReadings.createdAt))
              .limit(1);

            const previousValue = previousAcceptedReading
              ? Number(previousAcceptedReading.readingValue)
              : meter.baselineReading !== null
                ? Number(meter.baselineReading)
                : 0;

            const consumption = Math.max(
              Number(created.readingValue) - previousValue,
              0
            );

            const pricePerKwh = Number(tariff.pricePerKwh);
            const fixedFee = Number(tariff.fixedFee);
            const amount = consumption * pricePerKwh + fixedFee;

            const period = new Date(`${readingDate}T00:00:00`);

            if (Number.isNaN(period.getTime())) {
              throw new Error(`Invalid reading date: ${readingDate}`);
            }

            const billingPeriod = [
              period.getFullYear(),
              String(period.getMonth() + 1).padStart(2, "0"),
              "01",
            ].join("-");

            const due = new Date(period);
            due.setDate(due.getDate() + 15);

            const dueDate = [
              due.getFullYear(),
              String(due.getMonth() + 1).padStart(2, "0"),
              String(due.getDate()).padStart(2, "0"),
            ].join("-");

            console.log("BILL CREATION DEBUG:", {
              meterId,
              readingId: created.id,
              readingStatus: created.status,
              subscriptionId: subscription.id,
              tariffId: subscription.tariffId,
              previousReading: previousValue,
              consumption,
              amount,
              billingPeriod,
            });

            const insertedBills = await db
              .insert(bills)
              .values({
                subscriptionId: subscription.id,
                currentReadingId: created.id,
                previousReadingId: previousAcceptedReading?.id ?? null,
                billingPeriod,
                consumptionKwh: consumption.toFixed(2),
                amount: amount.toFixed(2),
                issueDate: readingDate,
                dueDate,
                pricePerKwhSnapshot: pricePerKwh.toFixed(2),
                fixedFeeSnapshot: fixedFee.toFixed(2),
                billStatus: "UNPAID",
              })
              .onConflictDoNothing()
              .returning({ id: bills.id });

            if (insertedBills.length > 0) {
              console.log("BILL INSERT RESULT: CREATED", insertedBills);
            } else {
              console.warn(
                "BILL INSERT RESULT: NO ROW CREATED. Possible duplicate subscription/month conflict.",
                {
                  subscriptionId: subscription.id,
                  billingPeriod,
                  readingId: created.id,
                }
              );
            }
          }
        }
      } catch (billingError) {
        console.error("Bill creation error:", billingError);
      }
    } else {
      console.log("BILL SKIPPED: Reading is FLAGGED and requires review.", {
        readingId: created.id,
        flagReason,
      });
    }

    return NextResponse.json(
      { reading: created, flagReason },
      { status: 201 }
    );
  } catch (err) {
    console.error("POST /api/worker/meter-readings error:", err);

    return NextResponse.json(
      { error: "Failed to save meter reading" },
      { status: 500 }
    );
  }
}