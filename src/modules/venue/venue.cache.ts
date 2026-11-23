import { getRedis } from "../../lib/redis";

// Search results are cached in Redis for 5 minutes. Instead of finding and
// deleting old keys, every venue or field change bumps a version number that is
// part of each key, so all old entries are skipped at once and expire on their own.
const VERSION_KEY = "venues:version";
const TTL_SECONDS = 300;

// Same query in any order → same key: {sport, area} and {area, sport} match.
export const cacheKey = (version: string, query: Record<string, unknown>) => {
  const sorted = Object.keys(query)
    .filter((k) => query[k] !== undefined)
    .sort()
    .map((k) => [k, query[k]]);
  return `venues:list:v${version}:${JSON.stringify(sorted)}`;
};

// Redis is a speed-up, not a dependency: if it fails, search still works from the database.
export const cachedSearch = async <T>(
  query: Record<string, unknown>,
  load: () => Promise<T>,
): Promise<{ value: T; hit: boolean }> => {
  let key: string | undefined;
  try {
    const redis = await getRedis();
    key = cacheKey((await redis.get(VERSION_KEY)) ?? "0", query);
    const cached = await redis.get(key);
    if (cached) return { value: JSON.parse(cached) as T, hit: true };
  } catch (error) {
    console.error("Venue cache read failed:", error);
  }

  const value = await load();
  if (key) {
    try {
      const redis = await getRedis();
      await redis.set(key, JSON.stringify(value), { EX: TTL_SECONDS });
    } catch (error) {
      console.error("Venue cache write failed:", error);
    }
  }
  return { value, hit: false };
};

export const clearVenueCache = async () => {
  try {
    await (await getRedis()).incr(VERSION_KEY);
  } catch (error) {
    console.error("Venue cache clear failed:", error);
  }
};
