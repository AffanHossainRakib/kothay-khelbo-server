// Dhaka is UTC+6 all year (no daylight saving). Business dates are plain
// "YYYY-MM-DD" strings in Dhaka time; the DB stores them as @db.Date (UTC
// midnight of that day). Hours run 0-29: 24-29 are after midnight but belong
// to the evening's business date (schema.md → Business date).

const OFFSET_MS = 6 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

// "2026-11-22" as Prisma wants it for a @db.Date column.
export const parseBusinessDate = (date: string) =>
  new Date(`${date}T00:00:00.000Z`);

export const toDateString = (date: Date) => date.toISOString().slice(0, 10);

// The calendar date in Dhaka right now (Vercel runs in UTC).
export const todayInDhaka = (now = new Date()) =>
  toDateString(new Date(now.getTime() + OFFSET_MS));

export const addDays = (date: string, days: number) =>
  toDateString(new Date(parseBusinessDate(date).getTime() + days * DAY_MS));

// The real moment an hour starts: Dhaka midnight of the business date + hour.
// slotStart("2026-12-05", 25) is 1 AM on 6 Dec in Dhaka.
export const slotStart = (date: string, hour: number) =>
  new Date(parseBusinessDate(date).getTime() - OFFSET_MS + hour * HOUR_MS);

// Friday (5) and Saturday (6) are the weekend in Bangladesh.
export const isWeekend = (date: string) =>
  [5, 6].includes(parseBusinessDate(date).getUTCDay());

// Peak: from 6 PM to closing (hours past midnight too), and all day Fri/Sat.
export const isPeak = (date: string, hour: number) =>
  hour >= 18 || isWeekend(date);
