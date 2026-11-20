import config from "../config";
import type { Role } from "../generated/prisma/enums";
import { jwtUtils } from "./jwt";

// `type` stops one kind of token being used as another: the auth middleware
// accepts only "access", the refresh endpoint only "refresh".
export const issueAccessToken = (user: { id: string; role: Role }) =>
  jwtUtils.createToken(
    { type: "access", userId: user.id, role: user.role },
    config.jwt_access_secret,
    config.jwt_access_expires_in,
  );

export const issueTokens = (user: { id: string; role: Role }) => ({
  accessToken: issueAccessToken(user),
  refreshToken: jwtUtils.createToken(
    { type: "refresh", userId: user.id },
    config.jwt_refresh_secret,
    config.jwt_refresh_expires_in,
  ),
});
