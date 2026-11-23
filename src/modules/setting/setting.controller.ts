import type { Request, Response } from "express";
import httpStatus from "http-status";
import { catchAsync } from "../../utils/catchAsync";
import { sendResponse } from "../../utils/sendResponse";
import { settingService } from "./setting.service";

const getCommission = catchAsync(async (_req: Request, res: Response) => {
  sendResponse(res, {
    statusCode: httpStatus.OK,
    message: "Commission rate",
    data: await settingService.getCommission(),
  });
});

const setCommission = catchAsync(async (req: Request, res: Response) => {
  sendResponse(res, {
    statusCode: httpStatus.OK,
    message: "Commission updated. It applies to new payments only.",
    data: await settingService.setCommission(
      req.user!.id,
      req.body.commissionPercent,
    ),
  });
});

export const settingController = { getCommission, setCommission };
