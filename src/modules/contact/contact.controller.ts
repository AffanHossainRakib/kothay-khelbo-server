import type { Request, Response } from "express";
import httpStatus from "http-status";
import { catchAsync } from "../../utils/catchAsync";
import { sendResponse } from "../../utils/sendResponse";
import { contactService } from "./contact.service";

const send = catchAsync(async (req: Request, res: Response) => {
  await contactService.send(req.body);
  sendResponse(res, {
    statusCode: httpStatus.OK,
    message: "Thanks, we'll reply within one working day.",
    data: null,
  });
});

export const contactController = { send };
