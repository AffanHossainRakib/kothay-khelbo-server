import { OAuth2Client, type TokenPayload } from "google-auth-library";
import httpStatus from "http-status";
import config from "../config";
import { AppError } from "../errors/AppError";

const googleClient = new OAuth2Client();

// Checks Google's signature, that the token was made for OUR client id
// (audience) and that it has not expired. Only then do we trust what it says.
export const verifyGoogleIdToken = async (idToken: string) => {
  let payload: TokenPayload | undefined;
  try {
    const ticket = await googleClient.verifyIdToken({
      idToken,
      audience: config.google_client_id,
    });
    payload = ticket.getPayload();
  } catch {
    throw new AppError(httpStatus.UNAUTHORIZED, "Invalid Google token");
  }

  if (!payload?.email || !payload.email_verified) {
    throw new AppError(
      httpStatus.UNAUTHORIZED,
      "Your Google email is not verified",
    );
  }

  return {
    googleId: payload.sub,
    email: payload.email.toLowerCase(),
    // Google almost always sends a name; fall back to the email if it doesn't.
    name: payload.name || payload.email,
    picture: payload.picture,
  };
};
