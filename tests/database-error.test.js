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
    databaseCode: "42P01",
    driver: "postgres",
  });
  assert.equal(JSON.stringify(details).includes("private"), false);
});

test("database diagnostics omit malformed adapter details", () => {
  assert.deepEqual(getDatabaseErrorDetails({
    code: "P2039",
    meta: { driverAdapterError: { cause: { kind: "unexpected", originalCode: "secret" } } },
  }), { code: "P2039" });
  assert.deepEqual(getDatabaseErrorDetails({}), { code: "UNKNOWN" });
});
