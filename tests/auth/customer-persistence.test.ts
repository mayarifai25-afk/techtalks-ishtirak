import assert from "node:assert/strict";
import test from "node:test";
import {
  buildStaffAccountRows,
  buildCustomerAccountRows,
  executeOrderedInsertBatch,
  getServerAssignedStaffFields,
  runStaffCleanupInOrder,
} from "../../lib/auth-user-records.ts";

const userId = "8fdb2d45-5e8a-4a55-bf12-41f0cae37058";
const timestamp = new Date("2026-01-01T00:00:00.000Z");

test("customer signup builds linked customer and user insert records", () => {
  const rows = buildCustomerAccountRows({
    userId,
    fullName: "Customer Name",
    address: "123 Main Street",
    phone: null,
    email: "Customer@Example.com",
    emailVerified: true,
    phoneVerified: false,
    createdAt: timestamp,
    updatedAt: timestamp,
  });

  assert.equal(rows.customer.id, rows.user.customerId);
  assert.equal(rows.user.role, "CUSTOMER");
  assert.notEqual(rows.user.customerId, null);
  assert.equal(rows.customer.phone, `no-phone:${userId}`);
  assert.equal(rows.user.phone, rows.customer.phone);
  assert.equal(rows.user.email, "customer@example.com");
});

test("phone-only customer signup leaves email NULL and marks the phone verified", () => {
  const rows = buildCustomerAccountRows({
    userId,
    fullName: "Customer Name",
    address: "123 Main Street",
    phone: "+96176123456",
    email: "temporary@example.invalid",
    emailVerified: false,
    phoneVerified: true,
    createdAt: timestamp,
    updatedAt: timestamp,
  });

  assert.equal(rows.customer.phone, "+96176123456");
  assert.equal(rows.user.phone, rows.customer.phone);
  assert.equal(rows.user.email, null);
  assert.equal(rows.user.phoneVerified, true);
  assert.equal(rows.user.customerId, rows.customer.id);
});

test("server-assigned worker and admin records always have NULL customer_id", () => {
  for (const role of ["worker", "admin"] as const) {
    const fields = getServerAssignedStaffFields(role);
    assert.equal(fields.role, role);
    assert.equal(fields.customerId, null);
  }
});

test("worker user and workers insert records share the pre-generated user id", () => {
  const rows = buildStaffAccountRows({
    userId,
    workerId: "6f617061-6cc0-424b-b207-507bd8bdc3a7",
    role: "worker",
    fullName: "Worker Name",
    email: "WORKER@example.com",
    emailVerified: false,
    createdAt: timestamp,
    updatedAt: timestamp,
  });

  assert.equal(rows.user.id, userId);
  assert.equal(rows.user.role, "WORKER");
  assert.equal(rows.user.customerId, null);
  assert.equal(rows.user.phone, `no-phone:${userId}`);
  assert.equal(rows.worker?.userId, userId);
  assert.equal(rows.worker?.id, "6f617061-6cc0-424b-b207-507bd8bdc3a7");
});

test("admin records have no workers row", () => {
  const rows = buildStaffAccountRows({
    userId,
    workerId: null,
    role: "admin",
    fullName: "Admin Name",
    email: "ADMIN@example.com",
    emailVerified: false,
    createdAt: timestamp,
    updatedAt: timestamp,
  });

  assert.equal(rows.user.role, "ADMIN");
  assert.equal(rows.user.customerId, null);
  assert.equal(rows.worker, null);
});

test("staff failure cleanup runs workers, users, then Better Auth records", async () => {
  const calls: string[] = [];

  await runStaffCleanupInOrder({
    deleteWorker: async () => {
      calls.push("workers");
    },
    deleteUser: async () => {
      calls.push("users");
    },
    deleteAuthRecords: async () => {
      calls.push("auth");
    },
  });

  assert.deepEqual(calls, ["workers", "users", "auth"]);
});

test("staff cleanup continues in order after an earlier cleanup failure", async () => {
  const calls: string[] = [];

  await assert.rejects(
    runStaffCleanupInOrder({
      deleteWorker: async () => {
        calls.push("workers");
        throw new Error("worker cleanup failed");
      },
      deleteUser: async () => {
        calls.push("users");
      },
      deleteAuthRecords: async () => {
        calls.push("auth");
      },
    }),
    AggregateError,
  );
  assert.deepEqual(calls, ["workers", "users", "auth"]);
});

test("linked signup inserts are passed once in the required batch order", async () => {
  const calls: string[][] = [];
  const result = await executeOrderedInsertBatch(
    async (statements) => {
      calls.push(statements);
      return "committed";
    },
    "customers row",
    "users row",
  );

  assert.equal(result, "committed");
  assert.deepEqual(calls, [["customers row", "users row"]]);
});

test("worker signup inserts users before workers in one batch", async () => {
  const calls: string[][] = [];
  const result = await executeOrderedInsertBatch(
    async (statements) => {
      calls.push(statements);
      return "committed";
    },
    "users row",
    "workers row",
  );

  assert.equal(result, "committed");
  assert.deepEqual(calls, [["users row", "workers row"]]);
});
