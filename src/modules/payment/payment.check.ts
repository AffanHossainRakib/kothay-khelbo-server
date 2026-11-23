import type { TValidation } from "../../lib/sslcommerz";
import { todayInDhaka } from "../../utils/dhakaTime";

// Is this SSLCommerz validation response a real payment for this exact
// payment row? Returns null when it is, otherwise the reason it isn't.
// Pure, so every rule is unit-tested.
export const checkValidation = (
  v: TValidation,
  payment: { tranId: string; amount: number },
) => {
  if (v.status !== "VALID" && v.status !== "VALIDATED") {
    return `Gateway says ${v.status}`;
  }
  if (v.tran_id !== payment.tranId) return "Transaction id doesn't match";
  if (v.currency !== "BDT") return "Currency isn't BDT";
  // "4800.00" from the gateway vs 4800 stored: compare as numbers.
  if (Number(v.amount) !== payment.amount) return "Amount doesn't match";
  return null;
};

// KK-20261122-8F2A1C: date for humans, random part so it can't be guessed.
export const newTranId = (now = new Date()) => {
  const day = todayInDhaka(now).replaceAll("-", "");
  const random = crypto.randomUUID().replaceAll("-", "").slice(0, 6);
  return `KK-${day}-${random.toUpperCase()}`;
};
