import type { Request, Response } from "express";
import httpStatus from "http-status";
import { catchAsync } from "../../utils/catchAsync";
import { sendResponse } from "../../utils/sendResponse";
import { reviewService } from "./review.service";
import type { TReviewList } from "./review.validation";

const create = catchAsync(async (req: Request, res: Response) => {
  sendResponse(res, {
    statusCode: httpStatus.CREATED,
    message: "Thanks for your review",
    data: await reviewService.create(req.user!.id, req.body),
  });
});

const listForVenue = catchAsync(async (req: Request, res: Response) => {
  const { data, meta } = await reviewService.listForVenue(
    req.params.id as string,
    req.validatedQuery as TReviewList,
  );
  sendResponse(res, {
    statusCode: httpStatus.OK,
    message: "Venue reviews",
    data,
    meta,
  });
});

export const reviewController = { create, listForVenue };
