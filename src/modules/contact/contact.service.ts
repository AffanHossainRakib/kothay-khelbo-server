import httpStatus from "http-status";
import config from "../../config";
import { sendContactEmail } from "../../emails";
import { AppError } from "../../errors/AppError";
import type { TContactInput } from "./contact.validation";

// Emails the message to the team inbox. Reply-To is the sender, so the team
// answers straight from their mail app. Nothing is stored in the database.
const send = async (input: TContactInput) => {
  if (!config.contact_inbox) {
    throw new AppError(
      httpStatus.INTERNAL_SERVER_ERROR,
      "The contact form isn't configured yet. Please email us instead.",
    );
  }

  await sendContactEmail(config.contact_inbox, input);
};

export const contactService = { send };
