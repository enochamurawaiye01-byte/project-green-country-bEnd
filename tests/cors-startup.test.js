const test = require("node:test");
const assert = require("node:assert/strict");
const { safeErrorDetails } = require("../src/server");

const originalNodeEnv = process.env.NODE_ENV;
const originalCorsOrigins = process.env.CORS_ORIGINS;

async function listenWithCorsOrigins(origins) {
  process.env.NODE_ENV = "production";
  if (origins === undefined) delete process.env.CORS_ORIGINS;
  else process.env.CORS_ORIGINS = origins;
  const appPath = require.resolve("../src/app");
  delete require.cache[appPath];
  const app = require(appPath);
  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve, reject) => {
    server.once("listening", resolve);
    server.once("error", reject);
  });
  return {
    server,
    origin: `http://127.0.0.1:${server.address().port}`,
  };
}

async function closeServer(server) {
  await new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  });
}

test.after(() => {
  if (originalNodeEnv === undefined) delete process.env.NODE_ENV;
  else process.env.NODE_ENV = originalNodeEnv;
  if (originalCorsOrigins === undefined) delete process.env.CORS_ORIGINS;
  else process.env.CORS_ORIGINS = originalCorsOrigins;
});

test("empty or unset production CORS allowlist permits only the deployed frontend origin", async () => {
  for (const [label, origins] of [["empty", ""], ["unset", undefined]]) {
    const { server, origin } = await listenWithCorsOrigins(origins);
    try {
      const noOrigin = await fetch(`${origin}/health`);
      assert.equal(noOrigin.status, 200, `${label} allowlist should permit requests without Origin`);
      assert.equal(noOrigin.headers.get("access-control-allow-origin"), null);

      const deployedFrontend = await fetch(`${origin}/health`, {
        headers: { Origin: "https://project-green-country.vercel.app" },
      });
      assert.equal(deployedFrontend.status, 200);
      assert.equal(
        deployedFrontend.headers.get("access-control-allow-origin"),
        "https://project-green-country.vercel.app"
      );
      const preflight = await fetch(`${origin}/health`, {
        method: "OPTIONS",
        headers: {
          Origin: "https://project-green-country.vercel.app",
          "Access-Control-Request-Method": "GET",
          "Access-Control-Request-Headers": "authorization,content-type",
        },
      });
      assert.equal(preflight.status, 204);
      assert.equal(
        preflight.headers.get("access-control-allow-origin"),
        "https://project-green-country.vercel.app"
      );

      const crossOrigin = await fetch(`${origin}/health`, {
        headers: { Origin: "https://unlisted.example.org" },
      });
      assert.equal(crossOrigin.status, 200);
      assert.equal(crossOrigin.headers.get("access-control-allow-origin"), null);
    } finally {
      await closeServer(server);
    }
  }
});

test("production CORS returns only an exact configured origin", async () => {
  const { server, origin } = await listenWithCorsOrigins("https://frontend.example.org");
  try {
    const allowed = await fetch(`${origin}/health`, {
      headers: { Origin: "https://frontend.example.org" },
    });
    assert.equal(allowed.headers.get("access-control-allow-origin"), "https://frontend.example.org");

    const unlisted = await fetch(`${origin}/health`, {
      headers: { Origin: "https://other.example.org" },
    });
    assert.equal(unlisted.headers.get("access-control-allow-origin"), null);
  } finally {
    await closeServer(server);
  }
});

test("startup error details preserve diagnostics while redacting credentials", () => {
  const details = safeErrorDetails(Object.assign(
    new Error(
      "ECONNREFUSED postgresql://db-user:db-password@db.example.org/app?password=url-secret " +
      "JWT_SECRET=jwt-secret SUPABASE_SERVICE_ROLE_KEY=service-secret " +
      "PAYSTACK_SECRET_KEY=paystack-secret Bearer token-secret"
    ),
    { code: "ECONNREFUSED" }
  ));

  assert.equal(details.name, "Error");
  assert.equal(details.code, "ECONNREFUSED");
  assert.match(details.message, /ECONNREFUSED/);
  for (const secret of [
    "db-user",
    "db-password",
    "url-secret",
    "jwt-secret",
    "service-secret",
    "paystack-secret",
    "token-secret",
  ]) {
    assert.equal(details.message.includes(secret), false);
  }
});
