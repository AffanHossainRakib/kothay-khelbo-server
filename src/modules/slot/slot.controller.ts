import type { Request, Response } from "express";
import httpStatus from "http-status";
import { catchAsync } from "../../utils/catchAsync";
import { sendResponse } from "../../utils/sendResponse";
import { slotService } from "./slot.service";

const listSlots = catchAsync(async (req: Request, res: Response) => {
  sendResponse(res, {
    statusCode: httpStatus.OK,
    message: "Slots retrieved",
    data: await slotService.listSlots(
      req.params.id as string,
      req.validatedQuery?.date as string,
    ),
  });
});

const createBlock = catchAsync(async (req: Request, res: Response) => {
  sendResponse(res, {
    statusCode: httpStatus.CREATED,
    message: "Hours blocked",
    data: await slotService.createBlock(
      req.params.id as string,
      req.user!.id,
      req.body,
    ),
  });
});

const listBlocks = catchAsync(async (req: Request, res: Response) => {
  sendResponse(res, {
    statusCode: httpStatus.OK,
    message: "Blocked hours",
    data: await slotService.listBlocks(
      req.params.id as string,
      req.user!.id,
      req.validatedQuery?.from as string | undefined,
    ),
  });
});

const deleteBlock = catchAsync(async (req: Request, res: Response) => {
  sendResponse(res, {
    statusCode: httpStatus.OK,
    message: "Hours unblocked",
    data: await slotService.deleteBlock(req.params.id as string, req.user!.id),
  });
});

export const slotController = {
  listSlots,
  createBlock,
  listBlocks,
  deleteBlock,
};
