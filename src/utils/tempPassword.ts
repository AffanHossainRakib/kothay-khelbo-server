import { randomInt } from "node:crypto";

// No look-alikes (0/O, 1/l/I), so it can be read from an email and typed.
const LETTERS = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ";
const DIGITS = "23456789";
const ALL = LETTERS + DIGITS;

const pick = (chars: string) => chars[randomInt(chars.length)];

// "Kx7m-Pq4t-Wz9r": 12 random characters in 3 groups (14 with dashes). Always
// has a letter and a digit, so it passes the normal password rule. randomInt
// comes from the OS's secure random source, unlike Math.random.
export const generateTempPassword = () => {
  const chars = Array.from({ length: 12 }, () => pick(ALL));
  // Force one letter and one digit at two random, different positions.
  const letterAt = randomInt(12);
  const digitAt = (letterAt + 1 + randomInt(11)) % 12;
  chars[letterAt] = pick(LETTERS);
  chars[digitAt] = pick(DIGITS);
  return [0, 4, 8].map((i) => chars.slice(i, i + 4).join("")).join("-");
};
