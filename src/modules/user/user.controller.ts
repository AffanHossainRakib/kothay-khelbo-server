import type { Request, Response } from "express";
import httpStatus from "http-status";
import { catchAsync } from "../../utils/catchAsync";
import { sendResponse } from "../../utils/sendResponse";
import { userService } from "./user.service";

const getMe = catchAsync(async (req: Request, res: Response) => {
  const user = await userService.getMe(req.user!.id);
  sendResponse(res, {
    statusCode: httpStatus.OK,
    message: "Profile retrieved",
    data: user,
  });
});

export const userController = { getMe };
