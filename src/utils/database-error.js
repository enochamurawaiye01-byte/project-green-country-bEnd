const SQLSTATE_PATTERN = /^[0-9A-Z]{5}$/;
const SUPPORTED_DRIVERS = new Set(["postgres", "mysql", "sqlite", "sqlserver"]);
const DIAGNOSTIC_KEYS = new Set([
  "cause",
  "code",
  "driverAdapterError",
  "kind",
  "message",
  "meta",
  "name",
  "originalCode",
  "originalMessage",
]);

function getDiagnosticKeys(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return [];
  return Object.keys(value).filter((key) => DIAGNOSTIC_KEYS.has(key)).sort();
}

function getDatabaseErrorDetails(error) {
  const meta = error?.meta;
  const adapterError = meta?.driverAdapterError;
  const cause = adapterError?.cause;
  const databaseCode = [
    cause?.originalCode,
    cause?.code,
    adapterError?.originalCode,
    meta?.originalCode,
    error?.cause?.originalCode,
    error?.cause?.code,
  ].find((code) => typeof code === "string" && SQLSTATE_PATTERN.test(code));
  const details = {
    code: typeof error?.code === "string" ? error.code : "UNKNOWN",
    errorKeys: getDiagnosticKeys(error),
    metaKeys: getDiagnosticKeys(meta),
    adapterErrorKeys: getDiagnosticKeys(adapterError),
    adapterCauseKeys: getDiagnosticKeys(cause),
  };
  if (databaseCode) details.databaseCode = databaseCode;
  if (SUPPORTED_DRIVERS.has(cause?.kind)) {
    details.driver = cause.kind;
  }
  if (/tenant(?:\s+or\s+user)?\s+not found/i.test(cause?.originalMessage || cause?.message || "")) {
    details.databaseIssue = "DATABASE_TENANT_NOT_FOUND";
  }
  return details;
}

module.exports = { getDatabaseErrorDetails };
