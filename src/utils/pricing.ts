import { isPeak } from "./dhakaTime";

export type TPriceLine = { hour: number; price: number; isPeak: boolean };

// Each hour costs the field's base or peak price; the booking stores both the
// total and the per-hour lines, so a later price change never alters it.
export const priceHours = (
  field: { basePrice: number; peakPrice: number },
  date: string,
  startHour: number,
  hours: number,
) => {
  const breakdown: TPriceLine[] = Array.from({ length: hours }, (_, i) => {
    const hour = startHour + i;
    const peak = isPeak(date, hour);
    return {
      hour,
      isPeak: peak,
      price: peak ? field.peakPrice : field.basePrice,
    };
  });
  return {
    amount: breakdown.reduce((sum, line) => sum + line.price, 0),
    breakdown,
  };
};
