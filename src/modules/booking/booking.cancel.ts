import { slotStart } from "../../utils/dhakaTime";

// Cancel at least this long before the first hour starts to get a refund.
export const REFUND_CUTOFF_HOURS = 24;

const HOUR_MS = 3_600_000;

// Exactly 24 hours before still counts. After-midnight hours (24-29) are
// measured from their real time, which slotStart works out.
export const isRefundable = (
  date: string,
  startHour: number,
  now = new Date(),
) =>
  slotStart(date, startHour).getTime() - now.getTime() >=
  REFUND_CUTOFF_HOURS * HOUR_MS;
