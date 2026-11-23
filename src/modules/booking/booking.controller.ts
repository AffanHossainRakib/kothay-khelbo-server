import type { Request, Response } from "express";
import httpStatus from "http-status";
import { catchAsync } from "../../utils/catchAsync";
import { sendResponse } from "../../utils/sendResponse";
import { bookingService } from "./booking.service";
import type { TMyBookingList, TOwnerBookingList } from "./booking.validation";

const create = catchAsync(async (req: Request, res: Response) => {
  sendResponse(res, {
    statusCode: httpStatus.CREATED,
    message: "Hours held for 10 minutes. Pay to confirm the booking.",
    data: await bookingService.create(req.user!.id, req.body),
  });
});

const listMine = catchAsync(async (req: Request, res: Response) => {
  const { data, meta } = await bookingService.listMine(
    req.user!.id,
    req.validatedQuery as TMyBookingList,
  );
  sendResponse(res, {
    statusCode: httpStatus.OK,
    message: "Your bookings",
    data,
    meta,
  });
});

const listForOwner = catchAsync(async (req: Request, res: Response) => {
  const { data, meta } = await bookingService.listForOwner(
    req.user!.id,
    req.validatedQuery as TOwnerBookingList,
  );
  sendResponse(res, {
    statusCode: httpStatus.OK,
    message: "Bookings for your venues",
    data,
    meta,
  });
});

const getById = catchAsync(async (req: Request, res: Response) => {
  sendResponse(res, {
    statusCode: httpStatus.OK,
    message: "Booking retrieved",
    data: await bookingService.getById(req.params.id as string, req.user!),
  });
});

const setOwnerStatus = catchAsync(async (req: Request, res: Response) => {
  const booking = await bookingService.setOwnerStatus(
    req.params.id as string,
    req.user!.id,
    req.body.status,
  );
  sendResponse(res, {
    statusCode: httpStatus.OK,
    message:
      booking.status === "COMPLETED"
        ? "Marked as played"
        : "Marked as a no-show",
    data: booking,
  });
});

const release = catchAsync(async (req: Request, res: Response) => {
  sendResponse(res, {
    statusCode: httpStatus.OK,
    message: "Hours released",
    data: await bookingService.release(req.params.id as string, req.user!.id),
  });
});

const cancel = catchAsync(async (req: Request, res: Response) => {
  const result = await bookingService.cancel(
    req.params.id as string,
    req.user!.id,
    req.body?.reason,
  );
  sendResponse(res, {
    statusCode: httpStatus.OK,
    message: result.refundRequested
      ? "Booking cancelled. A refund request was sent to our team."
      : "Booking cancelled. It was less than 24 hours before the start, so there's no refund.",
    data: result,
  });
});

export const bookingController = {
  cancel,
  create,
  listMine,
  listForOwner,
  getById,
  setOwnerStatus,
  release,
};
