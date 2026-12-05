const test = require("node:test");
const assert = require("node:assert/strict");
const { getDatabaseErrorDetails } = require("../src/utils/database-error");

test("database diagnostics include only the driver code and supported driver kind", () => {
  const error = {
    code: "P2039",
    message: "private database error detail",
    meta: {
      driverAdapterError: {
        cause: {
          kind: "postgres",
          originalCode: "42P01",
          originalMessage: "private SQL and row detail",
        },
      },
    },
  };

  const details = getDatabaseErrorDetails(error);

  assert.deepEqual(details, {
    code: "P2039",
    errorKeys: ["code", "message", "meta"],
    metaKeys: ["driverAdapterError"],
    adapterErrorKeys: ["cause"],
    adapterCauseKeys: ["kind", "originalCode", "originalMessage"],
    databaseCode: "42P01",
    driver: "postgres",
  });
  assert.equal(JSON.stringify(details).includes("private"), false);
});

test("database diagnostics omit malformed adapter details", () => {
  assert.deepEqual(getDatabaseErrorDetails({
    code: "P2039",
    meta: { driverAdapterError: { cause: { kind: "unexpected", originalCode: "secret" } } },
  }), {
    code: "P2039",
    errorKeys: ["code", "meta"],
    metaKeys: ["driverAdapterError"],
    adapterErrorKeys: ["cause"],
    adapterCauseKeys: ["kind", "originalCode"],
  });
  assert.deepEqual(getDatabaseErrorDetails({}), {
    code: "UNKNOWN",
    errorKeys: [],
    metaKeys: [],
    adapterErrorKeys: [],
    adapterCauseKeys: [],
  });
});

test("database diagnostics accept a SQLSTATE exposed as cause.code", () => {
  assert.equal(getDatabaseErrorDetails({
    code: "P2039",
    meta: { driverAdapterError: { cause: { code: "23514" } } },
  }).databaseCode, "23514");
});

test("database diagnostics classify a missing hosted database tenant without logging its message", () => {
  const details = getDatabaseErrorDetails({
    code: "P2039",
    meta: {
      driverAdapterError: {
        cause: {
          kind: "postgres",
          originalCode: "XX000",
          originalMessage: "Tenant or user not found for private-host",
        },
      },
    },
  });

  assert.equal(details.databaseIssue, "DATABASE_TENANT_NOT_FOUND");
  assert.equal(JSON.stringify(details).includes("private-host"), false);
});
