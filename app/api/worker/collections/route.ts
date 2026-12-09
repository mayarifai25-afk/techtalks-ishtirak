import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { eq, isNull, and } from "drizzle-orm";

import { db } from "@/db";
import { auth } from "@/lib/auth";

import { bills } from "@/db/bill-table";
import { payments } from "@/db/payment-table";
import { subscriptions } from "@/db/subscription-table";
import { meters } from "@/db/meter-table";
import { customers } from "@/db/customer-table";

async function getWorkerSession() {
  const requestHeaders = await headers();

  const session = await auth.api.getSession({
    headers: requestHeaders,
  });

  console.log("========== WORKER AUTH DEBUG ==========");
  console.log("SESSION:", !!session);
  console.log("USER:", session?.user?.id);
  console.log("ROLE:", session?.user?.role);
  console.log("=======================================");

  if (!session) {
    console.log("ERROR: No active session");
    return null;
  }
const role = String(session.user.role ?? "")
  .trim()
  .toUpperCase();

console.log("NORMALIZED ROLE:", role);

if (role !== "WORKER") {
  console.log("ERROR: Invalid worker role:", role);
  return null;
}

  return session;
}
// =========================
// GET: Fetch Collections
// =========================

export async function GET() {
  try {
    const session = await getWorkerSession();

    if (!session) {
      return NextResponse.json(
        { error: "Unauthorized" },
        { status: 401 }
      );
    }

    // Fetch bills without joining payments
    const rows = await db
      .select({
        billId: bills.id,
        customerName: customers.fullName,
        area: customers.address,
        meterNumber: meters.meterNumber,
        amount: bills.amount,
        issueDate: bills.issueDate,
        dueDate: bills.dueDate,
      })
      .from(bills)
      .innerJoin(
        subscriptions,
        eq(bills.subscriptionId, subscriptions.id)
      )
      .innerJoin(
        meters,
        eq(subscriptions.meterId, meters.id)
      )
      .innerJoin(
        customers,
        eq(meters.customerId, customers.id)
      )
      .orderBy(bills.issueDate);

    // Fetch all active payments
    const paymentRows = await db
      .select({
        billId: payments.billId,
        amountPaid: payments.amountPaid,
      })
      .from(payments)
      .where(isNull(payments.voidedAt));

    // Calculate total paid amount per bill
    const paymentTotals = new Map<string, number>();

    for (const payment of paymentRows) {
      const current =
        paymentTotals.get(payment.billId) ?? 0;

      paymentTotals.set(
        payment.billId,
        current + Number(payment.amountPaid)
      );
    }

    // Build final response
    const result = rows.map((row) => {
      const amount = Number(row.amount);

      const paidAmount =
        paymentTotals.get(row.billId) ?? 0;

      const remaining = Math.max(
        amount - paidAmount,
        0
      );

      let status:
        | "Paid"
        | "Unpaid"
        | "Partially Paid";

      if (remaining <= 0.001) {
        status = "Paid";
      } else if (paidAmount > 0) {
        status = "Partially Paid";
      } else {
        status = "Unpaid";
      }

      return {
        ...row,
        amount,
        paidAmount,
        remaining,
        status,
      };
    });

    return NextResponse.json(result);

  } catch (error) {
    console.error("Collections GET error:", error);

    return NextResponse.json(
      { error: "Could not fetch collections." },
      { status: 500 }
    );
  }
}

// =========================
// POST: Record Payment
// =========================

export async function POST(request: Request) {
  try {
    const session = await getWorkerSession();

    if (!session) {
      return NextResponse.json(
        { error: "Unauthorized" },
        { status: 401 }
      );
    }

    const body = await request.json();

    const billId = body.billId;
    const amount = Number(body.amount);

    if (
      typeof billId !== "string" ||
      !Number.isFinite(amount) ||
      amount <= 0
    ) {
      return NextResponse.json(
        { error: "Invalid payment details." },
        { status: 400 }
      );
    }

    // Find bill
    const [bill] = await db
      .select()
      .from(bills)
      .where(eq(bills.id, billId))
      .limit(1);

    if (!bill) {
      return NextResponse.json(
        { error: "Bill not found." },
        { status: 404 }
      );
    }

    const billAmount = Number(bill.amount);

    // Get all active payments
    const existingPayments = await db
      .select({
        amountPaid: payments.amountPaid,
      })
      .from(payments)
      .where(
        and(
          eq(payments.billId, billId),
          isNull(payments.voidedAt)
        )
      );

    // Calculate total already paid
    const totalPaid = existingPayments.reduce(
      (sum, payment) =>
        sum + Number(payment.amountPaid),
      0
    );

    const remaining = Math.max(
      billAmount - totalPaid,
      0
    );

    // Prevent overpayment
    if (amount > remaining + 0.001) {
      return NextResponse.json(
        {
          error: `Payment exceeds remaining amount. Remaining: ${remaining.toFixed(2)}`,
        },
        { status: 400 }
      );
    }

    // Record payment
    await db.insert(payments).values({
      billId,
      amountPaid: amount.toFixed(2),
      paymentMethod: "CASH",
      recordedBy: session.user.id,
    });

    // Update bill status if fully paid
    const newTotalPaid = totalPaid + amount;

    if (newTotalPaid >= billAmount - 0.001) {
      await db
        .update(bills)
        .set({
          billStatus: "PAID",
        })
        .where(eq(bills.id, billId));
    }

    return NextResponse.json({
      success: true,
      message: "Payment recorded successfully.",
      paidAmount: newTotalPaid,
      remaining: Math.max(
        billAmount - newTotalPaid,
        0
      ),
    });

 } catch (error) {
  console.error("Collections POST error:", error);

  return NextResponse.json(
    {
      error: "Could not record payment.",
      details:
        error instanceof Error
          ? error.message
          : String(error),
    },
    { status: 500 }
  );
}
}