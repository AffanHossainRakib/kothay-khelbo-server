// The platform keeps `percent` of each payment, rounded to whole taka; the
// owner gets the rest, so the two always add up to the amount.
export const splitAmount = (amount: number, percent: number) => {
  const commission = Math.round((amount * percent) / 100);
  return { commission, ownerEarning: amount - commission };
};
