require("dotenv").config();
const { prisma, pool } = require("./config/database");
const { validateRuntimeConfig } = require("./config/runtime-config");

function sanitizeLogText(value, fallback, maxLength) {
  return String(value || fallback)
    .replace(/\b(?:postgres(?:ql)?|mysql|mongodb(?:\+srv)?):\/\/[^\s"'`]+/gi, "[DATABASE_CONNECTION_REDACTED]")
    .replace(
      /\b(DATABASE_URL|JWT_SECRET|SUPABASE_[A-Z0-9_]*(?:KEY|TOKEN)|PAYSTACK_[A-Z0-9_]*(?:KEY|TOKEN)|password|passwd|secret|token|api[_-]?key|service[_-]?role[_-]?key)\b\s*[:=]\s*("[^"]*"|'[^']*'|[^\s,;]+)/gi,
      "$1=[REDACTED]"
    )
    .replace(/\bBearer\s+[A-Za-z0-9._~+/-]+=*/gi, "Bearer [REDACTED]")
    .slice(0, maxLength);
}

function safeErrorDetails(error) {
  return {
    name: sanitizeLogText(error?.name, "UnknownError", 100),
    code: sanitizeLogText(error?.code, "NO_ERROR_CODE", 100),
    message: sanitizeLogText(error?.message, "No error message", 500),
  };
}

async function startServer() {
  const { port } = validateRuntimeConfig();
  const app = require("./app");
  await prisma.$connect();
  const server = app.listen(port, "0.0.0.0");
  await new Promise((resolve, reject) => {
    server.once("listening", resolve);
    server.once("error", reject);
  });
  console.log("Backend server listening.");

  let shuttingDown = false;
  const shutdown = (signal) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`Received ${signal}; shutting down.`);
    server.close(async (error) => {
      if (error) {
        console.error("HTTP server shutdown failed:", { code: error.code || "UNKNOWN" });
        process.exitCode = 1;
      }
      try {
        await prisma.$disconnect();
        await pool.end();
      } catch (shutdownError) {
        console.error("Database shutdown failed:", { code: shutdownError.code || "UNKNOWN" });
        process.exitCode = 1;
      }
    });
  };
  process.once("SIGTERM", () => shutdown("SIGTERM"));
  process.once("SIGINT", () => shutdown("SIGINT"));
  return server;
}

if (require.main === module) {
  startServer().catch(async (error) => {
    console.error("Backend startup failed:", safeErrorDetails(error));
    try {
      await prisma.$disconnect();
      await pool.end();
    } catch (shutdownError) {
      console.error("Database cleanup after startup failure failed:", safeErrorDetails(shutdownError));
    }
    process.exitCode = 1;
  });
}

module.exports = { safeErrorDetails, startServer };
