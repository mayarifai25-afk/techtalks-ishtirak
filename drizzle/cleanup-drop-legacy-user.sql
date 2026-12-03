-- Step A (read-only): run this check after the application has been tested.
-- Do not proceed unless it returns zero rows.
SELECT
  conrelid::regclass AS referencing_table,
  conname AS constraint_name,
  pg_get_constraintdef(oid) AS constraint_definition
FROM pg_constraint
WHERE contype = 'f'
  AND confrelid = to_regclass('"user"')
ORDER BY conrelid::regclass::text, conname;

-- Step B (destructive): run ONLY after Step A returns zero rows and the app
-- has been tested successfully. Do not add CASCADE.
-- DROP TABLE "user";
