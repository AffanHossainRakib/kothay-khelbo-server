import type { Request, Response } from "express";
import httpStatus from "http-status";
import { catchAsync } from "../../utils/catchAsync";
import { sendResponse } from "../../utils/sendResponse";
import { ownerApplicationService } from "./ownerApplication.service";
import type { TApplicationList } from "./ownerApplication.validation";

const requestOtp = catchAsync(async (req: Request, res: Response) => {
  sendResponse(res, {
    statusCode: httpStatus.OK,
    message: "We sent a 6-digit code to your email",
    data: await ownerApplicationService.requestOtp(req.body.email),
  });
});

const verify = catchAsync(async (req: Request, res: Response) => {
  sendResponse(res, {
    statusCode: httpStatus.OK,
    message: "Email verified. You have 30 minutes to send the application.",
    data: await ownerApplicationService.verify(req.body.email, req.body.otp),
  });
});

const submit = catchAsync(async (req: Request, res: Response) => {
  sendResponse(res, {
    statusCode: httpStatus.CREATED,
    message: "Application sent. We'll email you once it's reviewed.",
    data: await ownerApplicationService.submit(
      req.textParts?.applicationToken,
      req.body,
      req.files as Record<string, Express.Multer.File[]> | undefined,
    ),
  });
});

const list = catchAsync(async (req: Request, res: Response) => {
  const { data, meta } = await ownerApplicationService.list(
    req.validatedQuery as TApplicationList,
  );
  sendResponse(res, {
    statusCode: httpStatus.OK,
    message: "Applications retrieved",
    data,
    meta,
  });
});

const getById = catchAsync(async (req: Request, res: Response) => {
  sendResponse(res, {
    statusCode: httpStatus.OK,
    message: "Application retrieved",
    data: await ownerApplicationService.getById(req.params.id as string),
  });
});

const decide = catchAsync(async (req: Request, res: Response) => {
  const result = await ownerApplicationService.decide(
    req.params.id as string,
    req.user!.id,
    req.body,
  );
  sendResponse(res, {
    statusCode: httpStatus.OK,
    message:
      result.status === "APPROVED"
        ? "Approved. The owner account and venue were created and the login was emailed."
        : "Rejected. The applicant was emailed the reason.",
    data: result,
  });
});

export const ownerApplicationController = {
  requestOtp,
  verify,
  submit,
  list,
  getById,
  decide,
};
