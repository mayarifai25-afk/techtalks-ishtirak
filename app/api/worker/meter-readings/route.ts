// Path: app/api/worker/meter-readings/route.ts
// Photo is required. Suspicious readings are saved as FLAGGED for review.
import { NextRequest, NextResponse } from "next/server";
import { headers } from "next/headers";
import { desc, eq, sql } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { db } from "@/Lib-temp/db";
import { customers, meters, meterReadings } from "@/drizzle/schema";

const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
// Keep in sync with LARGE_JUMP_MIN in MeterReadingsClient.tsx
const LARGE_JUMP_MIN = 3000;
const ALLOWED_MIME_TYPES = new Set(["image/jpeg", "image/png"]);

function isWorker(session: { user: { role?: unknown } } | null) {
  return (
    !!session && String(session.user.role ?? "").toUpperCase() === "WORKER"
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
      const customer = meter ? customerMap.get(meter.customerId) : undefined;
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
        completedReadings: (counts?.accepted ?? 0) + (counts?.approved ?? 0),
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
      return NextResponse.json({ error: "Meter is required" }, { status: 400 });
    }
    if (rawValue === "" || Number.isNaN(readingValue) || readingValue < 0) {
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
      return NextResponse.json({ error: "Meter not found" }, { status: 404 });
    }

    const [prevReadingRow] = await db
      .select({ readingValue: meterReadings.readingValue })
      .from(meterReadings)
      .where(eq(meterReadings.meterId, meterId))
      .orderBy(desc(meterReadings.createdAt))
      .limit(1);

    const prevReading = prevReadingRow
      ? Number(prevReadingRow.readingValue)
      : meter.baselineReading !== null
      ? Number(meter.baselineReading)
      : 0;

    // Suspicious readings are saved but flagged so a supervisor reviews them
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

    return NextResponse.json({ reading: created, flagReason }, { status: 201 });
  } catch (err) {
    console.error("POST /api/worker/meter-readings error:", err);
    return NextResponse.json(
      { error: "Failed to save meter reading" },
      { status: 500 }
    );
  }
}