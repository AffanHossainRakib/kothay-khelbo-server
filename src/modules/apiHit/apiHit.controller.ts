import type { Request, Response } from "express";
import httpStatus from "http-status";
import { catchAsync } from "../../utils/catchAsync";
import { sendResponse } from "../../utils/sendResponse";
import { apiHitService } from "./apiHit.service";

const createHit = catchAsync(async (_req: Request, res: Response) => {
  const result = await apiHitService.createHit();
  sendResponse(res, {
    statusCode: httpStatus.CREATED,
    message: "Hit recorded",
    data: result,
  });
});

const getHitCount = catchAsync(async (_req: Request, res: Response) => {
  const result = await apiHitService.getHitCount();
  sendResponse(res, {
    statusCode: httpStatus.OK,
    message: "Hit count retrieved",
    data: result,
  });
});

export const apiHitController = {
  createHit,
  getHitCount,
};
