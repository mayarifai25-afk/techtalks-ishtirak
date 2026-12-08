export const METER_READING_STATUSES = [
  "ACCEPTED",
  "FLAGGED",
  "APPROVED",
  "REJECTED",
  "new_value",
] as const;

export type ReadingStatus = (typeof METER_READING_STATUSES)[number];

export const CONSUMPTION_REFERENCE_STATUSES = [
  "APPROVED",
] as const satisfies readonly ReadingStatus[];

export function isConsumptionReferenceStatus(status: ReadingStatus): boolean {
  return (CONSUMPTION_REFERENCE_STATUSES as readonly ReadingStatus[]).includes(
    status,
  );
}

export function areReadingsApprovedForBilling(
  currentStatus: string,
  previousStatus: string,
): boolean {
  return currentStatus === "APPROVED" && previousStatus === "APPROVED";
}

export type ReadingReviewReason =
  | "DUPLICATE_VALUE"
  | "LOWER_THAN_PREVIOUS_ACCEPTED";

export const MAX_READING_PHOTO_BYTES = 5 * 1024 * 1024;
export const READING_PHOTO_MIME_TYPES = ["image/jpeg", "image/png"] as const;
const ZERO = BigInt(0);
const ONE_HUNDRED = BigInt(100);

function toCents(value: string): bigint {
  const [whole, fraction = ""] = value.split(".");
  return (
    BigInt(whole) * ONE_HUNDRED +
    BigInt(fraction.padEnd(2, "0").slice(0, 2))
  );
}

export function assessReading(
  currentValue: string,
  previousApprovedValue: string | null,
  duplicateValue: boolean,
): {
  status: "ACCEPTED" | "FLAGGED";
  reviewReason: ReadingReviewReason | null;
} {
  if (duplicateValue) {
    return { status: "FLAGGED", reviewReason: "DUPLICATE_VALUE" };
  }
  if (
    previousApprovedValue !== null &&
    toCents(currentValue) < toCents(previousApprovedValue)
  ) {
    return {
      status: "FLAGGED",
      reviewReason: "LOWER_THAN_PREVIOUS_ACCEPTED",
    };
  }
  return { status: "ACCEPTED", reviewReason: null };
}

export function calculateConsumption(
  currentValue: string,
  previousApprovedValue: string | null,
): string | null {
  if (previousApprovedValue === null) return null;
  const difference = toCents(currentValue) - toCents(previousApprovedValue);
  if (difference < ZERO) return null;
  return `${difference / ONE_HUNDRED}.${String(difference % ONE_HUNDRED).padStart(2, "0")}`;
}

export function hasValidReadingPhotoSignature(
  bytes: Uint8Array,
  mimeType: string,
): boolean {
  if (mimeType === "image/jpeg") {
    return (
      bytes.length >= 3 &&
      bytes[0] === 0xff &&
      bytes[1] === 0xd8 &&
      bytes[2] === 0xff
    );
  }
  if (mimeType === "image/png") {
    return (
      bytes.length >= 8 &&
      bytes[0] === 0x89 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x4e &&
      bytes[3] === 0x47 &&
      bytes[4] === 0x0d &&
      bytes[5] === 0x0a &&
      bytes[6] === 0x1a &&
      bytes[7] === 0x0a
    );
  }
  return false;
}
