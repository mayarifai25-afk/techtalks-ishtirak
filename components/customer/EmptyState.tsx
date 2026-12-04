// Shown when no customer could be loaded (no rows, or a database error).
export default function EmptyState({ error }: { error: string | null }) {
  return (
    <div className="cx-card">
      <h1>{error ? "Could not load your data" : "No customer found"}</h1>
      <p className="cx-since">
        {error
          ? "There was a problem connecting to the database."
          : "The customers table has no rows yet (or the DEMO_CUSTOMER_ID does not match any customer)."}
      </p>
      {error && <pre className="cx-pre">{error}</pre>}
    </div>
  );
}