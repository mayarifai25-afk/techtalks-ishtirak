import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import test from "node:test";

const migrationUrl = new URL(
  "../../drizzle/0003_meter-readings.sql",
  import.meta.url,
);
const snapshotUrl = new URL(
  "../../drizzle/meta/0003_snapshot.json",
  import.meta.url,
);
const journalUrl = new URL(
  "../../drizzle/meta/_journal.json",
  import.meta.url,
);

test("existing meter tables are not registered in a duplicate migration", async () => {
  const journal = JSON.parse(
    await readFile(fileURLToPath(journalUrl), "utf8"),
  ) as { entries: Array<{ tag: string }> };

  assert.equal(
    journal.entries.some((entry) => entry.tag === "0003_meter-readings"),
    false,
  );
  await assert.rejects(readFile(fileURLToPath(migrationUrl)), {
    code: "ENOENT",
  });
  await assert.rejects(readFile(fileURLToPath(snapshotUrl)), {
    code: "ENOENT",
  });
});
