const SQLSTATE_PATTERN = /^[0-9A-Z]{5}$/;
const SUPPORTED_DRIVERS = new Set(["postgres", "mysql", "sqlite", "sqlserver"]);

function getDatabaseErrorDetails(error) {
  const cause = error?.meta?.driverAdapterError?.cause;
  const details = {
    code: typeof error?.code === "string" ? error.code : "UNKNOWN",
  };
  if (typeof cause?.originalCode === "string" && SQLSTATE_PATTERN.test(cause.originalCode)) {
    details.databaseCode = cause.originalCode;
  }
  if (SUPPORTED_DRIVERS.has(cause?.kind)) {
    details.driver = cause.kind;
  }
  return details;
}

module.exports = { getDatabaseErrorDetails };
