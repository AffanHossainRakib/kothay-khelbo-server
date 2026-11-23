import { addDays, slotStart, todayInDhaka } from "./dhakaTime";

// Time windows and chart buckets for the dashboards, in Dhaka time.

export type TRange = "7d" | "30d" | "12m";

const monthKey = (year: number, monthIndex: number) => {
  const d = new Date(Date.UTC(year, monthIndex, 1));
  return d.toISOString().slice(0, 7); // "2026-11"
};

// The last 7 or 30 days (today included) or the last 12 months (this one
// included), plus the same-length window before it for "vs previous".
export const rangeWindow = (range: TRange, now = new Date()) => {
  const today = todayInDhaka(now);
  if (range === "12m") {
    const [y, m] = today.split("-").map(Number) as [number, number];
    const keys = Array.from({ length: 12 }, (_, i) => monthKey(y, m - 12 + i));
    return {
      unit: "month" as const,
      keys,
      start: slotStart(`${keys[0]}-01`, 0),
      previousStart: slotStart(`${monthKey(y, m - 24)}-01`, 0),
    };
  }
  const days = range === "7d" ? 7 : 30;
  const first = addDays(today, -(days - 1));
  return {
    unit: "day" as const,
    keys: Array.from({ length: days }, (_, i) => addDays(first, i)),
    start: slotStart(first, 0),
    previousStart: slotStart(addDays(first, -days), 0),
  };
};

// The 12 months of a calendar year and where the year starts and ends.
export const yearWindow = (year: number) => ({
  keys: Array.from({ length: 12 }, (_, i) => monthKey(year, i)),
  start: slotStart(`${year}-01-01`, 0),
  end: slotStart(`${year + 1}-01-01`, 0),
});

// SQL only returns buckets that have rows; charts need every bucket, so the
// missing ones become zeros.
export const fillSeries = <K extends string>(
  keys: string[],
  rows: ({ key: string } & Record<K, number>)[],
  fields: K[],
) => {
  const byKey = new Map(rows.map((r) => [r.key, r]));
  return keys.map((key) => {
    const row = byKey.get(key);
    const values = Object.fromEntries(
      fields.map((f) => [f, row ? Number(row[f]) : 0]),
    ) as Record<K, number>;
    return { key, ...values };
  });
};
