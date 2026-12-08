export type BillStatus = "UNPAID" | "PAID";
export type PaymentViewStatus = "ACTIVE" | "VOIDED";

const BILLING_PRODUCT_DIVISOR = BigInt(10_000);
const ROUNDING_HALF_UP = BILLING_PRODUCT_DIVISOR / BigInt(2);

function decimalToUnits(value: string, scale: number): bigint {
  const expression = new RegExp(`^(0|[1-9]\\d*)(?:\\.(\\d{1,${scale}}))?$`);
  const match = expression.exec(value);
  if (!match) throw new RangeError("Invalid decimal value.");

  const fraction = (match[2] ?? "").padEnd(scale, "0");
  return (
    BigInt(match[1]) * BigInt(10) ** BigInt(scale) +
    BigInt(fraction || "0")
  );
}

function unitsToDecimal(value: bigint, scale: number): string {
  const unit = BigInt(10) ** BigInt(scale);
  return `${value / unit}.${String(value % unit).padStart(scale, "0")}`;
}

export function compareReadings(left: string, right: string): number {
  const a = decimalToUnits(left, 2);
  const b = decimalToUnits(right, 2);
  return a < b ? -1 : a > b ? 1 : 0;
}

export function calculateConsumption(
  currentValue: string,
  previousApprovedValue: string | null,
): string | null {
  if (previousApprovedValue === null) return null;
  const difference =
    decimalToUnits(currentValue, 2) -
    decimalToUnits(previousApprovedValue, 2);
  if (difference < BigInt(0)) {
    throw new RangeError("Current reading is lower than the previous reading.");
  }
  return unitsToDecimal(difference, 2);
}

export function calculateBillAmount(
  consumptionKwh: string,
  pricePerKwh: string,
  fixedFee: string,
): string {
  const consumptionCents = decimalToUnits(consumptionKwh, 2);
  const priceUnits = decimalToUnits(pricePerKwh, 4);
  const fixedFeeCents = decimalToUnits(fixedFee, 2);
  const usageCents =
    (consumptionCents * priceUnits + ROUNDING_HALF_UP) /
    BILLING_PRODUCT_DIVISOR;
  return unitsToDecimal(usageCents + fixedFeeCents, 2);
}

export function compareMoney(left: string, right: string): number {
  const a = decimalToUnits(left, 2);
  const b = decimalToUnits(right, 2);
  return a < b ? -1 : a > b ? 1 : 0;
}

export function billingPeriodFromDate(readingDate: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(readingDate)) {
    throw new RangeError("Invalid reading date.");
  }
  const parsed = new Date(`${readingDate}T00:00:00.000Z`);
  if (
    Number.isNaN(parsed.getTime()) ||
    parsed.toISOString().slice(0, 10) !== readingDate
  ) {
    throw new RangeError("Invalid reading date.");
  }
  return `${readingDate.slice(0, 7)}-01`;
}

export function addCalendarDays(date: string, days: number): string {
  const value = new Date(`${date}T00:00:00.000Z`);
  if (
    Number.isNaN(value.getTime()) ||
    value.toISOString().slice(0, 10) !== date ||
    !Number.isInteger(days)
  ) {
    throw new RangeError("Invalid calendar date.");
  }
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

export function tariffIsEffectiveOn(
  readingDate: string,
  effectiveFrom: string,
  effectiveTo: string | null,
): boolean {
  return effectiveFrom <= readingDate && (effectiveTo === null || readingDate <= effectiveTo);
}

export type PaymentRejection =
  | "BILL_ALREADY_PAID"
  | "PAYMENT_ALREADY_RECORDED"
  | "PAYMENT_MUST_EQUAL_BILL_AMOUNT";

export function validateFullCashPayment(input: {
  billStatus: BillStatus;
  activePaymentExists: boolean;
  amountPaid: string;
  billAmount: string;
}): PaymentRejection | null {
  if (input.activePaymentExists) return "PAYMENT_ALREADY_RECORDED";
  if (input.billStatus !== "UNPAID") return "BILL_ALREADY_PAID";
  if (
    compareMoney(input.amountPaid, "0.00") <= 0 ||
    compareMoney(input.amountPaid, input.billAmount) !== 0
  ) {
    return "PAYMENT_MUST_EQUAL_BILL_AMOUNT";
  }
  return null;
}

export function validatePaymentVoid(input: {
  paymentIsVoided: boolean;
  billStatus: BillStatus;
}): "PAYMENT_ALREADY_VOIDED" | "PAYMENT_BILL_STATE_MISMATCH" | null {
  if (input.paymentIsVoided) return "PAYMENT_ALREADY_VOIDED";
  if (input.billStatus !== "PAID") return "PAYMENT_BILL_STATE_MISMATCH";
  return null;
}
