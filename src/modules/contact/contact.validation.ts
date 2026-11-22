import { z } from "zod";

export const CONTACT_TOPICS = [
  "BOOKING",
  "REFUND",
  "LISTING",
  "OTHER",
] as const;

const email = z.string().trim().toLowerCase().pipe(z.email("Invalid email"));
const name = z
  .string()
  .trim()
  .min(2, "Name must be at least 2 characters")
  .max(60, "Name must be at most 60 characters");

const message = z
  .string()
  .trim()
  .min(10, "Message must be at least 10 charcaters")
  .max(2000, "Message must be at most 2000 characters");

const send = z.object({
  name,
  email,
  topic: z.enum(CONTACT_TOPICS, "Choose a topic"),
  message,
});

export type TContactInput = z.infer<typeof send>;

export const contactValidation = { send };
