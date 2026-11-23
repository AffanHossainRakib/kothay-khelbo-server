import { prisma } from "../../lib/prisma";
import { slotStart, toDateString, todayInDhaka } from "../../utils/dhakaTime";
import { expireStaleHoldsNow } from "../booking/booking.hold";
import { clearVenueCache } from "../venue/venue.cache";

// Clean-up that no visitor triggered: unpaid holds past their 10 minutes
// become EXPIRED (their hours are freed), and paid bookings whose last hour
// has ended become COMPLETED. Running it twice changes nothing the second time.
const sweep = async () => {
  const expired = await expireStaleHoldsNow();

  const now = new Date();
  const candidates = await prisma.booking.findMany({
    where: {
      status: "CONFIRMED",
      date: { lte: new Date(`${todayInDhaka(now)}T00:00:00.000Z`) },
    },
    select: { id: true, date: true, startHour: true, hours: true },
  });
  const finished = candidates
    .filter(
      (b) => slotStart(toDateString(b.date), b.startHour + b.hours) <= now,
    )
    .map((b) => b.id);
  const { count: completed } = finished.length
    ? await prisma.booking.updateMany({
        where: { id: { in: finished }, status: "CONFIRMED" },
        data: { status: "COMPLETED" },
      })
    : { count: 0 };

  if (expired) await clearVenueCache();
  return { expired, completed, ranAt: now.toISOString() };
};

export const jobService = { sweep };
