import type { Request, Response } from "express";
import httpStatus from "http-status";
import { catchAsync } from "../../utils/catchAsync";
import { sendResponse } from "../../utils/sendResponse";
import { statsService } from "./stats.service";
import type { TAdminStatsQuery, TOwnerStatsQuery } from "./stats.validation";

const admin = catchAsync(async (req: Request, res: Response) => {
  const { range } = req.validatedQuery as TAdminStatsQuery;
  sendResponse(res, {
    statusCode: httpStatus.OK,
    message: "Platform stats",
    data: await statsService.admin(range),
  });
});

const owner = catchAsync(async (req: Request, res: Response) => {
  const { year } = req.validatedQuery as TOwnerStatsQuery;
  sendResponse(res, {
    statusCode: httpStatus.OK,
    message: "Your venue stats",
    data: await statsService.owner(req.user!.id, year),
  });
});

export const statsController = { admin, owner };
