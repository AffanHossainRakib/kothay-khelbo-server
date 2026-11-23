import type { Server } from "node:http";
import app from "./app";
import config from "./config";
import { prisma } from "./lib/prisma";
import { getRedis } from "./lib/redis";

let server: Server | undefined;

const main = async () => {
  try {
    await prisma.$connect();
    // With a driver adapter $connect can be lazy; a real query proves the DB is reachable.
    await prisma.$queryRaw`SELECT 1`;
    console.log("Connected to the database successfully.");

    // Fail at boot instead of on the first OTP. (On Vercel, getRedis() connects lazily instead.)
    await getRedis();
    console.log("Connected to Redis successfully.");

    server = app.listen(config.port, () => {
      console.log(`Server is listening on port ${config.port}`);
    });
    // e.g. EADDRINUSE when another copy is still running: say so and stop,
    // instead of an unhandled error event.
    server.on("error", async (error: NodeJS.ErrnoException) => {
      console.error(
        error.code === "EADDRINUSE"
          ? `Port ${config.port} is already in use. Stop the other server first.`
          : "Server error:",
        error.code === "EADDRINUSE" ? "" : error,
      );
      await prisma.$disconnect();
      process.exit(1);
    });
  } catch (error) {
    console.error("Error starting the server:", error);
    await prisma.$disconnect();
    process.exit(1);
  }
};

// Local runs: Ctrl+C sends SIGINT; process managers send SIGTERM.
// Stop taking new requests, let open ones finish, then close the DB.
const shutdown = (signal: string) => {
  console.log(`${signal} received, shutting down.`);
  if (!server) process.exit(0);
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
};

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));

main();
