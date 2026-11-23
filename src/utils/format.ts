// Text for emails, in the same style as the web app's lib/format.ts.

const money = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 });

// 142600 → "৳1,42,600" (lakh grouping)
export const formatMoney = (taka: number) => `৳${money.format(taka)}`;

// Hours run 0-29; 24-29 are after midnight on the same business date.
const formatHour = (hour: number) => {
  const h = hour % 24;
  return `${h % 12 || 12} ${h < 12 ? "AM" : "PM"}`;
};

// (19, 2) → "7 PM to 9 PM"
export const formatHourRange = (startHour: number, hours: number) =>
  `${formatHour(startHour)} to ${formatHour(startHour + hours)}`;

const longDate = new Intl.DateTimeFormat("en-GB", {
  timeZone: "UTC",
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
});

// A business date (stored as UTC midnight) → "Saturday, 22 November 2026"
export const formatBusinessDate = (date: Date) => longDate.format(date);
