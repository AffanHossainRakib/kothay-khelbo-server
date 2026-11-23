import { randomBytes, randomUUID } from "node:crypto";
import type { Prisma } from "../src/generated/prisma/client";
import { prisma } from "../src/lib/prisma";
import { splitAmount } from "../src/utils/commission";
import {
  addDays,
  parseBusinessDate,
  slotStart,
  todayInDhaka,
} from "../src/utils/dhakaTime";
import { hashPassword } from "../src/utils/password";
import { priceHours } from "../src/utils/pricing";

// Past activity so the dashboards and charts have something real to show:
// about 6 months of played bookings with paid payments, plus reviews.
// Every seeded payment has gatewayResponse.seeded = true (explained in the
// README); bookings made in the app always go through the SSLCommerz sandbox.
// Runs once: if seeded payments exist, it does nothing.

const DAYS = 180;
const COMMISSION = 10;

// Players besides the demo one. Random passwords: nobody logs in as them.
export const EXTRA_PLAYERS = [
  {
    email: "rafi.hasan@kothaykhelbo.demo",
    name: "Rafi Hasan",
    phone: "01712345678",
  },
  {
    email: "tanvir.sarkar@kothaykhelbo.demo",
    name: "Tanvir Sarkar",
    phone: "01555667788",
  },
  {
    email: "mitu.akter@kothaykhelbo.demo",
    name: "Mitu Akter",
    phone: "01911223344",
  },
  {
    email: "arif.khan@kothaykhelbo.demo",
    name: "Arif Khan",
    phone: "01822334455",
  },
  {
    email: "fahim.rahman@kothaykhelbo.demo",
    name: "Fahim Rahman",
    phone: "01633445566",
  },
  {
    email: "sadia.islam@kothaykhelbo.demo",
    name: "Sadia Islam",
    phone: "01744556677",
  },
];

const COMMENTS = [
  "Turf was clean and the lights were bright enough for a night game.",
  "Good pitch, but the changing room needs a fan.",
  "Booked at 9 PM, started on time. Staff were helpful.",
  "Grass is a bit worn near the goals. Still fine for 5-a-side.",
  "Easy to find from the main road. Parking is limited.",
  "Great for after-office games. We'll come back next week.",
  "Nets had a few holes, otherwise a solid venue.",
  "Price is fair for the peak hour. Water was available.",
  "Rooftop gets hot in the afternoon, evenings are much better.",
  "Floor was a little slippery after rain, ask them to dry it first.",
];

// Same numbers on every run, so the demo data doesn't change between seeds.
const mulberry32 = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const random = mulberry32(42);
const pick = <T>(items: T[]) => items[Math.floor(random() * items.length)] as T;
const between = (min: number, max: number) =>
  min + Math.floor(random() * (max - min + 1));
const rating = () => {
  const r = random();
  return r < 0.4 ? 5 : r < 0.75 ? 4 : r < 0.9 ? 3 : r < 0.97 ? 2 : 1;
};

const chunks = <T>(rows: T[], size = 500) =>
  Array.from({ length: Math.ceil(rows.length / size) }, (_, i) =>
    rows.slice(i * size, (i + 1) * size),
  );

export const seedHistory = async () => {
  const already = await prisma.payment.count({
    where: { gatewayResponse: { path: ["seeded"], equals: true } },
  });
  if (already > 0) {
    console.log(`Booking history already seeded (${already} payments)`);
    return;
  }

  for (const p of EXTRA_PLAYERS) {
    const profile = { name: p.name, phone: p.phone };
    await prisma.user.upsert({
      where: { email: p.email },
      create: {
        email: p.email,
        password: await hashPassword(randomBytes(24).toString("hex")),
        role: "PLAYER",
        signupMethod: "EMAIL",
        profile: { create: profile },
      },
      update: { profile: { update: profile } },
    });
  }
  const players = await prisma.user.findMany({
    where: { role: "PLAYER", email: { endsWith: "@kothaykhelbo.demo" } },
    select: { id: true },
  });
  const fields = await prisma.field.findMany({
    where: { deletedAt: null, venue: { status: "APPROVED", deletedAt: null } },
    select: {
      id: true,
      venueId: true,
      basePrice: true,
      peakPrice: true,
      venue: { select: { openHour: true, closeHour: true } },
    },
  });

  const today = todayInDhaka();
  const taken = new Set<string>();
  const bookings: Prisma.BookingCreateManyInput[] = [];
  const slots: {
    fieldId: string;
    date: Date;
    hour: number;
    bookingId: string;
  }[] = [];
  const payments: Prisma.PaymentCreateManyInput[] = [];
  const reviews: Prisma.ReviewCreateManyInput[] = [];

  for (let ago = DAYS; ago >= 1; ago--) {
    const date = addDays(today, -ago);
    // Business grows over the months: about 2 a day at first, 7 recently.
    const perDay = between(1, 3) + Math.round((4 * (DAYS - ago)) / DAYS);
    for (let n = 0; n < perDay; n++) {
      const field = pick(fields);
      const hours = random() < 0.7 ? 1 : 2;
      // Evenings are busiest.
      const latest = field.venue.closeHour - hours;
      const startHour =
        random() < 0.65
          ? between(
              Math.max(field.venue.openHour, Math.min(17, latest)),
              latest,
            )
          : between(field.venue.openHour, latest);
      const hourList = Array.from({ length: hours }, (_, i) => startHour + i);
      if (hourList.some((h) => taken.has(`${field.id}|${date}|${h}`))) continue;
      for (const h of hourList) taken.add(`${field.id}|${date}|${h}`);

      const id = randomUUID();
      const { amount, breakdown } = priceHours(field, date, startHour, hours);
      const start = slotStart(date, startHour);
      const paidAt = new Date(start.getTime() - between(1, 72) * 3_600_000);
      const status = random() < 0.95 ? "COMPLETED" : "NO_SHOW";
      const playerId = pick(players).id;
      bookings.push({
        id,
        playerId,
        fieldId: field.id,
        date: parseBusinessDate(date),
        startHour,
        hours,
        amount,
        priceBreakdown: breakdown,
        status,
        expiresAt: new Date(paidAt.getTime() + 8 * 60_000),
        createdAt: new Date(paidAt.getTime() - 2 * 60_000),
      });
      for (const hour of hourList) {
        slots.push({
          fieldId: field.id,
          date: parseBusinessDate(date),
          hour,
          bookingId: id,
        });
      }
      payments.push({
        bookingId: id,
        tranId: `KK-${date.replaceAll("-", "")}-${randomUUID().replaceAll("-", "").slice(0, 6).toUpperCase()}`,
        amount,
        commissionPercent: COMMISSION,
        ...splitAmount(amount, COMMISSION),
        status: "PAID",
        cardType: pick(["BKASH-BKash", "NAGAD-Nagad", "VISA-Dutch Bangla"]),
        gatewayResponse: { seeded: true },
        paidAt,
        createdAt: paidAt,
      });
      if (status === "COMPLETED" && random() < 0.35) {
        reviews.push({
          bookingId: id,
          playerId,
          venueId: field.venueId,
          rating: rating(),
          comment: random() < 0.6 ? pick(COMMENTS) : null,
          createdAt: new Date(start.getTime() + between(2, 48) * 3_600_000),
        });
      }
    }
  }

  for (const rows of chunks(bookings))
    await prisma.booking.createMany({ data: rows });
  for (const rows of chunks(slots))
    await prisma.occupiedSlot.createMany({ data: rows });
  for (const rows of chunks(payments))
    await prisma.payment.createMany({ data: rows });
  for (const rows of chunks(reviews))
    await prisma.review.createMany({ data: rows });

  // The venue's stored average and count (the review endpoint keeps them in
  // step after this).
  const stats = await prisma.review.groupBy({
    by: ["venueId"],
    _avg: { rating: true },
    _count: true,
  });
  for (const s of stats) {
    await prisma.venue.update({
      where: { id: s.venueId },
      data: {
        ratingAvg: Math.round((s._avg.rating ?? 0) * 10) / 10,
        ratingCount: s._count,
      },
    });
  }
  console.log(
    `Seeded history: ${bookings.length} played bookings, ${reviews.length} reviews`,
  );
};
