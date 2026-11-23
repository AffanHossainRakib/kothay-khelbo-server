import { getRedis } from "../lib/redis";

// Read-through cache for small JSON results. Redis is a speed-up only: if it
// fails, the value is loaded from the database as if there were no cache.
export const cached = async <T>(
  key: string,
  ttlSeconds: number,
  load: () => Promise<T>,
): Promise<T> => {
  try {
    const hit = await (await getRedis()).get(key);
    if (hit) return JSON.parse(hit) as T;
  } catch (error) {
    console.error(`Cache read failed (${key}):`, error);
  }
  const value = await load();
  try {
    await (await getRedis()).set(key, JSON.stringify(value), {
      EX: ttlSeconds,
    });
  } catch (error) {
    console.error(`Cache write failed (${key}):`, error);
  }
  return value;
};
