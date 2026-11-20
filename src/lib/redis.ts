import { createClient } from "redis";
import config from "../config";

const client = createClient({ url: config.redis_url });

client.on("error", (error) => {
  console.error("Redis error:", error);
});

let connecting: Promise<unknown> | undefined;

// Connects on first use. On Vercel there is no server.ts boot step, so each
// function instance opens its connection the first time it needs Redis.
// The promise is kept so parallel callers share one connect() instead of racing.
export const getRedis = async () => {
  if (!client.isOpen) {
    connecting ??= client.connect().catch((error) => {
      connecting = undefined;
      throw error;
    });
    await connecting;
  }
  return client;
};
