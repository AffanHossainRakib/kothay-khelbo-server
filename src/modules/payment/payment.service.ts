import { waitUntil } from "@vercel/functions";
import httpStatus from "http-status";
import { sendBookingConfirmedEmail, sendLatePaymentEmail } from "../../emails";
import { AppError } from "../../errors/AppError";
import { Prisma } from "../../generated/prisma/client";
import type { PaymentStatus } from "../../generated/prisma/enums";
import { prisma } from "../../lib/prisma";
import {
  initSession,
  type TValidation,
  validatePayment,
} from "../../lib/sslcommerz";
import { splitAmount } from "../../utils/commission";
import { toDateString } from "../../utils/dhakaTime";
import { getPaginationParams } from "../../utils/pagination";
import {
  expireStaleHolds,
  expireStaleHoldsNow,
  hourRange,
} from "../booking/booking.hold";
import { assertTransition } from "../booking/booking.state";
import { getCommissionPercent } from "../setting/setting.service";
import { clearVenueCache } from "../venue/venue.cache";
import { checkValidation, newTranId } from "./payment.check";
import type { TPaymentList } from "./payment.validation";

// Start (or retry) paying a held booking. Returns the gateway page URL.
const initiate = async (playerId: string, bookingId: string) => {
  await expireStaleHoldsNow({ id: bookingId });
  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    select: {
      playerId: true,
      status: true,
      amount: true,
      payment: { select: { status: true } },
      field: { select: { name: true, venue: { select: { name: true } } } },
      player: {
        select: {
          email: true,
          profile: { select: { name: true, phone: true } },
        },
      },
    },
  });
  if (!booking || booking.playerId !== playerId) {
    throw new AppError(httpStatus.NOT_FOUND, "Booking not found");
  }
  if (booking.payment?.status === "PAID") {
    throw new AppError(httpStatus.CONFLICT, "This booking is already paid");
  }
  if (booking.status !== "PENDING_PAYMENT") {
    throw new AppError(
      httpStatus.CONFLICT,
      "The 10-minute hold has ended. Pick the hours again.",
    );
  }

  const commissionPercent = await getCommissionPercent();
  const split = splitAmount(booking.amount, commissionPercent);
  // A fresh tranId on every attempt: SSLCommerz refuses a reused one.
  const tranId = newTranId();
  const fields = {
    tranId,
    amount: booking.amount,
    commissionPercent,
    ...split,
    status: "PENDING" as const,
  };
  await prisma.payment.upsert({
    where: { bookingId },
    create: { bookingId, ...fields },
    update: fields,
  });

  const gatewayUrl = await initSession({
    tranId,
    bookingId,
    amount: booking.amount,
    productName: `${booking.field.venue.name}, ${booking.field.name}`,
    customer: {
      name: booking.player.profile?.name ?? booking.player.email,
      email: booking.player.email,
      // SSLCommerz requires a phone number; the profile may not have one.
      phone: booking.player.profile?.phone ?? "Not given",
    },
  });
  return { tranId, gatewayUrl };
};

const paidBookingSelect = {
  id: true,
  status: true,
  fieldId: true,
  date: true,
  startHour: true,
  hours: true,
  amount: true,
  field: { select: { name: true, venue: { select: { name: true } } } },
  player: { select: { email: true, profile: { select: { name: true } } } },
} satisfies Prisma.BookingSelect;

type TPaidData = {
  tranId: string;
  valId: string;
  bankTranId?: string;
  cardType?: string;
  gatewayResponse: Prisma.InputJsonValue;
  paidAt: Date;
};

// Nothing more happens to a payment in one of these states through a callback.
const SETTLED: PaymentStatus[] = ["PAID", "REFUNDED"];

// Marks the payment PAID and, if the hours can be had, the booking CONFIRMED,
// all in one transaction. Returns what happened, or "duplicate" if another
// call (IPN vs success redirect) already did it.
const settle = async (
  paymentId: string,
  bookingId: string,
  paid: TPaidData,
  retake: boolean,
) =>
  prisma.$transaction(async (tx) => {
    // Only one caller can move it to PAID; the second one sees count 0. A
    // refunded payment stays refunded, even if its callback is sent again.
    const { count } = await tx.payment.updateMany({
      where: { id: paymentId, status: { notIn: SETTLED } },
      data: { status: "PAID", ...paid },
    });
    if (count === 0) return "duplicate" as const;

    // Still PENDING_PAYMENT: its OccupiedSlot rows are there, even if expiresAt
    // has passed. Checked and changed in one query, so a hold that expires or is
    // released at this very moment can't slip in between.
    const claimed = await tx.booking.updateMany({
      where: { id: bookingId, status: "PENDING_PAYMENT" },
      data: { status: "CONFIRMED" },
    });
    if (claimed.count === 1) return "confirmed" as const;

    const booking = await tx.booking.findUniqueOrThrow({
      where: { id: bookingId },
      select: paidBookingSelect,
    });
    if (booking.status === "EXPIRED" && retake) {
      assertTransition("EXPIRED", "CONFIRMED");
      const hours = hourRange(booking.startHour, booking.hours);
      // Free hours whose own holds ran out, then take them back. If anyone
      // holds or booked one of them, the unique index throws P2002 and this
      // whole transaction rolls back (handled by the caller).
      await expireStaleHolds(tx, {
        fieldId: booking.fieldId,
        date: booking.date,
        occupiedSlots: { some: { hour: { in: hours } } },
      });
      await tx.occupiedSlot.createMany({
        data: hours.map((hour) => ({
          fieldId: booking.fieldId,
          date: booking.date,
          hour,
          bookingId,
        })),
      });
      await tx.booking.update({
        where: { id: bookingId },
        data: { status: "CONFIRMED" },
      });
      return "confirmed" as const;
    }
    // Paid, but the hours are gone (or the hold was released): the money
    // goes back through a refund request the admins see.
    await tx.refund.upsert({
      where: { bookingId },
      create: { bookingId, amount: booking.amount },
      update: {},
    });
    return "taken" as const;
  });

export type TConfirmResult =
  | { ok: true; tranId: string }
  | { ok: false; tranId?: string; reason: string };

// Called by the success redirect and by the IPN. The browser's word is never
// enough: the val_id is checked with SSLCommerz's validation API first.
const confirm = async (
  tranId?: string,
  valId?: string,
): Promise<TConfirmResult> => {
  if (!tranId || !valId) return { ok: false, tranId, reason: "missing" };
  const select = {
    id: true,
    tranId: true,
    amount: true,
    status: true,
    bookingId: true,
  } satisfies Prisma.PaymentSelect;
  let payment = await prisma.payment.findUnique({ where: { tranId }, select });
  if (payment && SETTLED.includes(payment.status)) return { ok: true, tranId };

  const validation: TValidation = await validatePayment(valId);
  // Each "Pay" click replaces the tranId. With two gateway tabs open the player
  // may pay in the older one, so find the payment by the booking id that
  // SSLCommerz sends back with its (verified) answer.
  if (!payment && validation.value_a) {
    payment = await prisma.payment.findUnique({
      where: { bookingId: validation.value_a },
      select,
    });
  }
  if (!payment) return { ok: false, tranId, reason: "unknown" };
  if (SETTLED.includes(payment.status)) {
    console.error(
      `Payment ${tranId}: booking already paid as ${payment.tranId}. Return this money by hand.`,
    );
    return { ok: true, tranId: payment.tranId };
  }
  const problem = checkValidation(validation, {
    tranId,
    amount: payment.amount,
  });
  if (problem) {
    console.warn(`Payment ${tranId} not confirmed: ${problem}`);
    return { ok: false, tranId, reason: "invalid" };
  }

  const paid: TPaidData = {
    tranId,
    valId,
    bankTranId: validation.bank_tran_id,
    cardType: validation.card_type,
    gatewayResponse: validation as Prisma.InputJsonValue,
    paidAt: new Date(),
  };
  let outcome: "confirmed" | "taken" | "duplicate";
  try {
    outcome = await settle(payment.id, payment.bookingId, paid, true);
  } catch (error) {
    if (
      !(error instanceof Prisma.PrismaClientKnownRequestError) ||
      error.code !== "P2002"
    ) {
      throw error;
    }
    // Someone else has those hours now. Record the money anyway.
    outcome = await settle(payment.id, payment.bookingId, paid, false);
  }
  if (outcome === "duplicate") return { ok: true, tranId };

  await clearVenueCache();
  const booking = await prisma.booking.findUniqueOrThrow({
    where: { id: payment.bookingId },
    select: paidBookingSelect,
  });
  const email = {
    email: booking.player.email,
    name: booking.player.profile?.name ?? "there",
    venue: booking.field.venue.name,
    field: booking.field.name,
    date: booking.date,
    startHour: booking.startHour,
    hours: booking.hours,
    amount: booking.amount,
    tranId,
  };
  // Gmail takes seconds, and the player's browser waits on this callback, so
  // send in the background. waitUntil keeps the Vercel function alive until
  // the mail is out; locally the promise just runs. A mail problem is logged,
  // never failing the callback: the payment is saved either way.
  const send =
    outcome === "confirmed" ? sendBookingConfirmedEmail : sendLatePaymentEmail;
  waitUntil(
    send(email).catch((error) =>
      console.error(`Payment ${tranId}: email not sent`, error),
    ),
  );
  return { ok: true, tranId };
};

// Gateway reported a failed or cancelled attempt. Only a PENDING payment
// changes; the hold stays until it runs out, so the player can retry.
const markUnpaid = async (
  tranId: string | undefined,
  status: Extract<PaymentStatus, "FAILED" | "CANCELLED">,
) => {
  if (!tranId) return;
  await prisma.payment.updateMany({
    where: { tranId, status: "PENDING" },
    data: { status },
  });
};

const listSelect = {
  id: true,
  tranId: true,
  amount: true,
  commissionPercent: true,
  commission: true,
  ownerEarning: true,
  status: true,
  cardType: true,
  paidAt: true,
  createdAt: true,
  booking: {
    select: {
      id: true,
      status: true,
      date: true,
      startHour: true,
      hours: true,
      expiresAt: true,
      field: {
        select: {
          name: true,
          sport: { select: { name: true } },
          venue: {
            select: { id: true, name: true, area: { select: { name: true } } },
          },
        },
      },
    },
  },
} satisfies Prisma.PaymentSelect;

type TListRow = Prisma.PaymentGetPayload<{ select: typeof listSelect }>;

const toView = <T extends TListRow>(p: T) => ({
  ...p,
  booking: { ...p.booking, date: toDateString(p.booking.date) },
});

const list = async (
  where: Prisma.PaymentWhereInput,
  query: TPaymentList,
  withPlayer: boolean,
) => {
  const { page, limit, skip } = getPaginationParams(query);
  const [rows, total] = await prisma.$transaction([
    prisma.payment.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip,
      take: limit,
      select: {
        ...listSelect,
        booking: {
          select: {
            ...listSelect.booking.select,
            ...(withPlayer && {
              player: {
                select: { email: true, profile: { select: { name: true } } },
              },
            }),
          },
        },
      },
    }),
    prisma.payment.count({ where }),
  ]);
  return { data: rows.map(toView), meta: { page, limit, total } };
};

const listMine = (playerId: string, query: TPaymentList) =>
  list({ booking: { playerId }, status: query.status }, query, false);

const listAll = (query: TPaymentList) => {
  const term = query.searchTerm;
  return list(
    {
      status: query.status,
      ...(term && {
        OR: [
          { tranId: { contains: term, mode: "insensitive" } },
          {
            booking: {
              player: { email: { contains: term, mode: "insensitive" } },
            },
          },
          {
            booking: {
              field: {
                venue: { name: { contains: term, mode: "insensitive" } },
              },
            },
          },
        ],
      }),
    },
    query,
    true,
  );
};

// The success and cancel pages read this. Only the payer sees it (others 404).
const getByTranId = async (tranId: string, playerId: string) => {
  // So a hold that ran out shows as EXPIRED, not as still held.
  await expireStaleHoldsNow({ payment: { tranId } });
  const payment = await prisma.payment.findUnique({
    where: { tranId },
    select: {
      ...listSelect,
      booking: { select: { ...listSelect.booking.select, playerId: true } },
    },
  });
  if (!payment || payment.booking.playerId !== playerId) {
    throw new AppError(httpStatus.NOT_FOUND, "Payment not found");
  }
  return toView(payment);
};

export const paymentService = {
  initiate,
  confirm,
  markUnpaid,
  listMine,
  listAll,
  getByTranId,
};
