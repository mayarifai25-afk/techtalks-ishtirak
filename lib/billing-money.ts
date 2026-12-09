/**
 * Exact money math for bills (TDD R2, test T-03). No floating point.
 * Matches the database CHECK: amount = ROUND(consumption * price + fixed_fee, 2).
 * Inputs are the decimal STRINGS that Drizzle returns for NUMERIC columns.
 */
const toUnits = (v: string, scale: number): bigint => {
  const s = v.trim();
  if (!/^\d+(\.\d+)?$/.test(s)) throw new Error(`Invalid decimal: ${v}`);
  const [i, f = ""] = s.split(".");
  return BigInt(i + f.padEnd(scale, "0").slice(0, scale)); // extra digits are not allowed by the column scale
};

/** amount in cents, half-up. consumption: 2 dp, price: 4 dp, fee: 2 dp. */
export function computeBillAmount(consumptionKwh: string, pricePerKwh: string, fixedFee: string): string {
  const total = toUnits(consumptionKwh, 2) * toUnits(pricePerKwh, 4) + toUnits(fixedFee, 2) * BigInt(10000); // unit = 1e-6 USD
  const cents = (total + BigInt(5000)) / BigInt(10000);
  const s = cents.toString().padStart(3, "0");
  return `${s.slice(0, -2)}.${s.slice(-2)}`;
}

/** current - previous as a 2 dp string; negative means the reading must be FLAGGED (no bill). */
export function computeConsumption(current: string, previous: string): string {
  const d = toUnits(current, 2) - toUnits(previous, 2);
  const neg = d < BigInt(0), a = (neg ? -d : d).toString().padStart(3, "0");
  return `${neg ? "-" : ""}${a.slice(0, -2)}.${a.slice(-2)}`;
}

/** 'YYYY-MM' of a 'YYYY-MM-DD' reading date. */
export const billingPeriod = (readingDate: string) => readingDate.slice(0, 7);

/** due date = issue date + 10 days (UTC-safe, 'YYYY-MM-DD'). */
export function dueDate(issueDate: string, days = 10): string {
  const d = new Date(`${issueDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
