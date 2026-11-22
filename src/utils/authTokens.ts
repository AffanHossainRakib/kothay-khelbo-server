import config from "../config";
import type { Role } from "../generated/prisma/enums";
import { jwtUtils } from "./jwt";

type TTokenUser = {
  id: string;
  role: Role;
  mustChangePassword?: boolean;
};

// `type` stops one kind of token being used as another: the auth middleware
// accepts only "access", the refresh endpoint only "refresh".
// `mustChangePassword` is only a hint for the web app's route guard (it can
// redirect without an API call); the API itself always reads it from the DB.
export const issueAccessToken = (user: TTokenUser) =>
  jwtUtils.createToken(
    {
      type: "access",
      userId: user.id,
      role: user.role,
      mustChangePassword: user.mustChangePassword ?? false,
    },
    config.jwt_access_secret,
    config.jwt_access_expires_in,
  );

export const issueTokens = (user: TTokenUser) => ({
  accessToken: issueAccessToken(user),
  refreshToken: jwtUtils.createToken(
    { type: "refresh", userId: user.id },
    config.jwt_refresh_secret,
    config.jwt_refresh_expires_in,
  ),
});
