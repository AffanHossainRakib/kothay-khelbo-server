import type { Request, Response } from "express";
import httpStatus from "http-status";
import { catchAsync } from "../../utils/catchAsync";
import { sendResponse } from "../../utils/sendResponse";
import { fieldService } from "./field.service";

const create = catchAsync(async (req: Request, res: Response) => {
  sendResponse(res, {
    statusCode: httpStatus.CREATED,
    message: "Field added",
    data: await fieldService.create(
      req.params.venueId as string,
      req.user!.id,
      req.body,
    ),
  });
});

const update = catchAsync(async (req: Request, res: Response) => {
  sendResponse(res, {
    statusCode: httpStatus.OK,
    message: "Field updated",
    data: await fieldService.update(
      req.params.id as string,
      req.user!.id,
      req.body,
    ),
  });
});

const remove = catchAsync(async (req: Request, res: Response) => {
  sendResponse(res, {
    statusCode: httpStatus.OK,
    message: "Field removed",
    data: await fieldService.remove(req.params.id as string, req.user!.id),
  });
});

export const fieldController = { create, update, remove };
