import type { Request, Response } from "express";
import httpStatus from "http-status";
import { clearAuthCookies, setAuthCookies } from "../../utils/authCookies";
import { catchAsync } from "../../utils/catchAsync";
import { getToken } from "../../utils/getToken";
import { sendResponse } from "../../utils/sendResponse";
import { authService } from "./auth.service";

// Every login-type response does both: sets httpOnly cookies (for browsers and
// Postman calling the API directly) and returns the tokens in the JSON body
// (for the Next.js server, which stores them in its own cookies).

const register = catchAsync(async (req: Request, res: Response) => {
  await authService.register(req.body);
  sendResponse(res, {
    statusCode: httpStatus.OK,
    message: "We sent a 6-digit code to your email. It expires in 10 minutes.",
    data: null,
  });
});

const verifyEmail = catchAsync(async (req: Request, res: Response) => {
  const result = await authService.verifyEmail(req.body);
  setAuthCookies(res, result);
  sendResponse(res, {
    statusCode: httpStatus.CREATED,
    message: "Email verified. Your account is ready.",
    data: result,
  });
});

const login = catchAsync(async (req: Request, res: Response) => {
  const result = await authService.login(req.body);
  setAuthCookies(res, result);
  sendResponse(res, {
    statusCode: httpStatus.OK,
    message: "Logged in",
    data: result,
  });
});

const refresh = catchAsync(async (req: Request, res: Response) => {
  // Body first, then the Authorization header, then the refreshToken cookie.
  const refreshToken = req.body?.refreshToken ?? getToken(req, "refreshToken");
  const result = await authService.refresh(refreshToken);
  setAuthCookies(res, result);
  sendResponse(res, {
    statusCode: httpStatus.OK,
    message: "Access token refreshed",
    data: result,
  });
});

const googleLogin = catchAsync(async (req: Request, res: Response) => {
  const result = await authService.googleLogin(req.body.idToken);
  setAuthCookies(res, result);
  sendResponse(res, {
    statusCode: httpStatus.OK,
    message: "Logged in with Google",
    data: result,
  });
});

// Removes the cookies. Tokens are stateless, so a token copied elsewhere keeps
// working until it expires (access 15 min, refresh 7 days).
const logout = catchAsync(async (_req: Request, res: Response) => {
  clearAuthCookies(res);
  sendResponse(res, {
    statusCode: httpStatus.OK,
    message: "Logged out",
    data: null,
  });
});

const changePassword = catchAsync(async (req: Request, res: Response) => {
  const result = await authService.changePassword(req.user!.id, req.body);
  setAuthCookies(res, result);
  sendResponse(res, {
    statusCode: httpStatus.OK,
    message: "Password changed",
    data: result,
  });
});

const setPassword = catchAsync(async (req: Request, res: Response) => {
  await authService.setPassword(req.user!.id, req.body.newPassword);
  sendResponse(res, {
    statusCode: httpStatus.OK,
    message:
      "Password set. You can now also log in with your email and password.",
    data: null,
  });
});

const forgotPassword = catchAsync(async (req: Request, res: Response) => {
  await authService.forgotPassword(req.body.email);
  sendResponse(res, {
    statusCode: httpStatus.OK,
    message:
      "If an account uses this email, we sent it a 6-digit code. It expires in 10 minutes.",
    data: null,
  });
});

const resetPassword = catchAsync(async (req: Request, res: Response) => {
  await authService.resetPassword(req.body);
  sendResponse(res, {
    statusCode: httpStatus.OK,
    message: "Password reset. Log in with your new password.",
    data: null,
  });
});

export const authController = {
  register,
  verifyEmail,
  login,
  refresh,
  googleLogin,
  logout,
  changePassword,
  setPassword,
  forgotPassword,
  resetPassword,
};
