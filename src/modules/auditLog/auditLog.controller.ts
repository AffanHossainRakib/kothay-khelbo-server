import type { Request, Response } from "express";
import httpStatus from "http-status";
import { catchAsync } from "../../utils/catchAsync";
import { sendResponse } from "../../utils/sendResponse";
import { auditLogService } from "./auditLog.service";
import type { TAuditLogList } from "./auditLog.validation";

const list = catchAsync(async (req: Request, res: Response) => {
  const { data, meta } = await auditLogService.list(
    req.validatedQuery as TAuditLogList,
  );
  sendResponse(res, {
    statusCode: httpStatus.OK,
    message: "Audit logs",
    data,
    meta,
  });
});

export const auditLogController = { list };
