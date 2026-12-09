import assert from "node:assert/strict";
import test from "node:test";
import {
  meterCreateSchema,
  readingCreateSchema,
  readingPhotoSchema,
  readingReviewSchema,
} from "../../lib/validation.ts";
import {
  areReadingsApprovedForBilling,
  assessReading,
  calculateConsumption,
  CONSUMPTION_REFERENCE_STATUSES,
  hasValidReadingPhotoSignature,
  isConsumptionReferenceStatus,
  METER_READING_STATUSES,
  MAX_READING_PHOTO_BYTES,
} from "../../lib/reading-domain.ts";

test("reading statuses match the existing database enum values", () => {
  assert.deepEqual(METER_READING_STATUSES, [
    "ACCEPTED",
    "FLAGGED",
    "APPROVED",
    "REJECTED",
    "new_value",
  ]);
  assert.deepEqual(CONSUMPTION_REFERENCE_STATUSES, ["APPROVED"]);
  assert.equal(isConsumptionReferenceStatus("APPROVED"), true);
  assert.equal(isConsumptionReferenceStatus("ACCEPTED"), false);
});

test("billing requires both current and previous readings to be approved", () => {
  assert.equal(areReadingsApprovedForBilling("APPROVED", "APPROVED"), true);

  for (const status of [
    "ACCEPTED",
    "FLAGGED",
    "REJECTED",
    "new_value",
    "UNDOCUMENTED",
  ]) {
    assert.equal(areReadingsApprovedForBilling(status, "APPROVED"), false);
    assert.equal(areReadingsApprovedForBilling("APPROVED", status), false);
  }
});

test("reading creation accepts non-negative values with at most two decimals", () => {
  const parsed = readingCreateSchema.safeParse({
    meterId: "11111111-1111-4111-8111-111111111111",
    readingDate: "2026-11-11",
    readingValue: "1250.5",
  });

  assert.equal(parsed.success, true);
  if (parsed.success) assert.equal(parsed.data.readingValue, "1250.50");
});

test("reading creation rejects negative, over-precision, and impossible values", () => {
  const base = {
    meterId: "11111111-1111-4111-8111-111111111111",
    readingDate: "2026-11-11",
    readingValue: "1",
  };

  assert.equal(
    readingCreateSchema.safeParse({ ...base, readingValue: "-1" }).success,
    false,
  );
  assert.equal(
    readingCreateSchema.safeParse({ ...base, readingValue: "1.001" }).success,
    false,
  );
  assert.equal(
    readingCreateSchema.safeParse({ ...base, readingDate: "2026-02-30" }).success,
    false,
  );
});

test("meter IDs are supplied by the administrator and validated, not generated", () => {
  assert.equal(
    meterCreateSchema.safeParse({
      customerId: "11111111-1111-4111-8111-111111111111",
      meterNumber: "M-REAL-001",
    }).success,
    true,
  );
  assert.equal(
    meterCreateSchema.safeParse({
      customerId: "not-a-customer",
      meterNumber: "M-REAL-001",
    }).success,
    false,
  );
});

test("duplicate and decreasing readings are flagged; only approved values set consumption", () => {
  assert.deepEqual(assessReading("12.34", "12.34", true), {
    status: "FLAGGED",
    reviewReason: "DUPLICATE_VALUE",
  });
  assert.deepEqual(assessReading("9.99", "10.00", false), {
    status: "FLAGGED",
    reviewReason: "LOWER_THAN_PREVIOUS_ACCEPTED",
  });
  assert.deepEqual(assessReading("10.01", "10.00", false), {
    status: "ACCEPTED",
    reviewReason: null,
  });
  assert.equal(calculateConsumption("10.01", "10.00"), "0.01");
  assert.equal(calculateConsumption("10.01", null), null);
  assert.equal(calculateConsumption("9.99", "10.00"), null);
});

test("review decisions map only to existing approve and reject statuses", () => {
  assert.equal(
    readingReviewSchema.safeParse({ decision: "REQUEST_CORRECTION" }).success,
    false,
  );
  assert.equal(
    readingReviewSchema.safeParse({ decision: "APPROVE" }).success,
    true,
  );
});

test("reading photos require JPEG or PNG and are limited to 5 MB", () => {
  const validPhoto = new File(
    [Uint8Array.from([0xff, 0xd8, 0xff])],
    "meter.jpg",
    { type: "image/jpeg" },
  );
  assert.equal(readingPhotoSchema.safeParse({ photo: validPhoto }).success, true);
  assert.equal(
    readingPhotoSchema.safeParse({
      photo: new File([new Uint8Array(1)], "meter.gif", {
        type: "image/gif",
      }),
    }).success,
    false,
  );
  assert.equal(
    readingPhotoSchema.safeParse({
      photo: new File([new Uint8Array(MAX_READING_PHOTO_BYTES + 1)], "large.png", {
        type: "image/png",
      }),
    }).success,
    false,
  );
  assert.equal(
    hasValidReadingPhotoSignature(
      Uint8Array.from([0xff, 0xd8, 0xff]),
      "image/jpeg",
    ),
    true,
  );
  assert.equal(
    hasValidReadingPhotoSignature(
      Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      "image/png",
    ),
    true,
  );
  assert.equal(
    hasValidReadingPhotoSignature(Uint8Array.from([0, 0, 0]), "image/jpeg"),
    false,
  );
});
