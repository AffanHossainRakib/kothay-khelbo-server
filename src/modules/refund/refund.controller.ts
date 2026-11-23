import type { Request, Response } from "express";
import httpStatus from "http-status";
import { catchAsync } from "../../utils/catchAsync";
import { sendResponse } from "../../utils/sendResponse";
import { refundService } from "./refund.service";
import type { TRefundList } from "./refund.validation";

const list = catchAsync(async (req: Request, res: Response) => {
  const { data, meta } = await refundService.list(
    req.validatedQuery as TRefundList,
  );
  sendResponse(res, {
    statusCode: httpStatus.OK,
    message: "Refund requests",
    data,
    meta,
  });
});

const decide = catchAsync(async (req: Request, res: Response) => {
  const refund = await refundService.decide(
    req.params.id as string,
    req.user!.id,
    req.body,
  );
  sendResponse(res, {
    statusCode: httpStatus.OK,
    message:
      refund.status === "APPROVED" ? "Refund approved" : "Refund rejected",
    data: refund,
  });
});

export const refundController = { list, decide };
