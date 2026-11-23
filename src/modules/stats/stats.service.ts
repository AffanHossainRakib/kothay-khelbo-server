import type { Prisma } from "../../generated/prisma/client";
import { prisma } from "../../lib/prisma";
import { cached } from "../../utils/cache";
import { parseBusinessDate, todayInDhaka } from "../../utils/dhakaTime";
import {
  fillSeries,
  rangeWindow,
  type TRange,
  yearWindow,
} from "../../utils/series";

// Revenue counts PAID payments only (refunded ones are excluded), dated by
// when they were paid, in Dhaka time (+6 hours).
const paidBetween = (start: Date, end?: Date) =>
  ({
    status: "PAID",
    paidAt: { gte: start, ...(end && { lt: end }) },
  }) satisfies Prisma.PaymentWhereInput;

type TBucket = {
  key: string;
  bookings: number;
  revenue: number;
  commission: number;
};

const adminStats = async (range: TRange) => {
  const w = rangeWindow(range);
  const format = w.unit === "day" ? "YYYY-MM-DD" : "YYYY-MM";

  const [current, previous, series, perArea, topVenues, counts] =
    await Promise.all([
      prisma.payment.aggregate({
        where: paidBetween(w.start),
        _count: true,
        _sum: { amount: true, commission: true },
      }),
      prisma.payment.aggregate({
        where: paidBetween(w.previousStart, w.start),
        _count: true,
        _sum: { amount: true },
      }),
      prisma.$queryRaw<TBucket[]>`
        SELECT to_char(p."paidAt" + interval '6 hours', ${format}) AS key,
               count(*)::int AS bookings,
               sum(p.amount)::int AS revenue,
               sum(p.commission)::int AS commission
        FROM payments p
        WHERE p.status = 'PAID' AND p."paidAt" >= ${w.start}
        GROUP BY 1`,
      prisma.$queryRaw<{ area: string; bookings: number }[]>`
        SELECT a.name AS area, count(*)::int AS bookings
        FROM payments p
        JOIN bookings b ON b.id = p."bookingId"
        JOIN fields f ON f.id = b."fieldId"
        JOIN venues v ON v.id = f."venueId"
        JOIN areas a ON a.id = v."areaId"
        WHERE p.status = 'PAID' AND p."paidAt" >= ${w.start}
        GROUP BY a.name
        ORDER BY bookings DESC`,
      prisma.$queryRaw<
        { id: string; name: string; bookings: number; revenue: number }[]
      >`
        SELECT v.id, v.name, count(*)::int AS bookings, sum(p.amount)::int AS revenue
        FROM payments p
        JOIN bookings b ON b.id = p."bookingId"
        JOIN fields f ON f.id = b."fieldId"
        JOIN venues v ON v.id = f."venueId"
        WHERE p.status = 'PAID' AND p."paidAt" >= ${w.start}
        GROUP BY v.id, v.name
        ORDER BY revenue DESC
        LIMIT 5`,
      prisma.$transaction([
        prisma.venue.count({ where: { status: "APPROVED", deletedAt: null } }),
        prisma.venue.count({ where: { status: "PENDING", deletedAt: null } }),
        prisma.ownerApplication.count({ where: { status: "PENDING" } }),
        prisma.refund.count({ where: { status: "PENDING" } }),
      ]),
    ]);
  const [liveVenues, pendingVenues, pendingApplications, pendingRefunds] =
    counts;

  return {
    range,
    unit: w.unit,
    totals: {
      bookings: current._count,
      revenue: current._sum.amount ?? 0,
      commission: current._sum.commission ?? 0,
      previousBookings: previous._count,
      previousRevenue: previous._sum.amount ?? 0,
      liveVenues,
    },
    series: fillSeries(w.keys, series, ["bookings", "revenue", "commission"]),
    perArea,
    topVenues,
    waiting: { pendingApplications, pendingVenues, pendingRefunds },
  };
};

// Five minutes is fresh enough for a dashboard and saves 8 queries per view.
const admin = (range: TRange) =>
  cached(`stats:admin:${range}`, 300, () => adminStats(range));

const owner = async (
  ownerId: string,
  year = Number(todayInDhaka().slice(0, 4)),
) => {
  const w = yearWindow(year);
  const today = todayInDhaka();
  const todayDate = parseBusinessDate(today);
  const venueOf = { venue: { ownerId } };

  const [months, schedule, toMark, pendingVenues, liveVenues] =
    await Promise.all([
      prisma.$queryRaw<
        {
          key: string;
          bookings: number;
          gross: number;
          commission: number;
          net: number;
        }[]
      >`
        SELECT to_char(p."paidAt" + interval '6 hours', 'YYYY-MM') AS key,
               count(*)::int AS bookings,
               sum(p.amount)::int AS gross,
               sum(p.commission)::int AS commission,
               sum(p."ownerEarning")::int AS net
        FROM payments p
        JOIN bookings b ON b.id = p."bookingId"
        JOIN fields f ON f.id = b."fieldId"
        JOIN venues v ON v.id = f."venueId"
        WHERE v."ownerId" = ${ownerId} AND p.status = 'PAID'
          AND p."paidAt" >= ${w.start} AND p."paidAt" < ${w.end}
        GROUP BY 1`,
      prisma.booking.findMany({
        where: {
          date: todayDate,
          field: venueOf,
          status: { in: ["CONFIRMED", "COMPLETED", "NO_SHOW"] },
        },
        orderBy: { startHour: "asc" },
        select: {
          id: true,
          startHour: true,
          hours: true,
          status: true,
          amount: true,
          field: { select: { name: true, venue: { select: { name: true } } } },
          player: {
            select: { profile: { select: { name: true, phone: true } } },
          },
        },
      }),
      // Paid games from today or earlier not yet marked played or no-show.
      prisma.booking.count({
        where: {
          status: "CONFIRMED",
          date: { lte: todayDate },
          field: venueOf,
        },
      }),
      prisma.venue.count({
        where: { ownerId, status: "PENDING", deletedAt: null },
      }),
      prisma.venue.count({
        where: { ownerId, status: "APPROVED", deletedAt: null },
      }),
    ]);

  const byMonth = fillSeries(w.keys, months, [
    "bookings",
    "gross",
    "commission",
    "net",
  ]);
  const sum = (k: "bookings" | "gross" | "commission" | "net") =>
    byMonth.reduce((total, m) => total + m[k], 0);
  return {
    year,
    totals: {
      bookings: sum("bookings"),
      gross: sum("gross"),
      commission: sum("commission"),
      net: sum("net"),
    },
    byMonth,
    thisMonth: byMonth.find((m) => m.key === today.slice(0, 7)) ?? null,
    today: { date: today, schedule },
    attention: { toMark, pendingVenues, liveVenues },
  };
};

export const statsService = { admin, owner };
