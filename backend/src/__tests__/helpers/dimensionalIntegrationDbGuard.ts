/** Enforced before live DB integration tests (local test database only). */
export function assertDimensionalIntegrationDatabaseAllowed(): void {
  const rawHost = process.env.DB_HOST;
  const host = rawHost === undefined || rawHost === "" ? "127.0.0.1" : rawHost;
  const allowedHost = host === "127.0.0.1" || host === "localhost";
  const dbName = process.env.DB_NAME || "mrp_db";
  const testDb = dbName.endsWith("_test");

  if (!allowedHost || !testDb) {
    throw new Error(
      `Dimensional integration tests refuse to run: DB_HOST must be unset, localhost, or 127.0.0.1 (got ${JSON.stringify(
        rawHost ?? "(unset)"
      )}) and DB_NAME must end with "_test" (got ${JSON.stringify(dbName)}).`
    );
  }
}
