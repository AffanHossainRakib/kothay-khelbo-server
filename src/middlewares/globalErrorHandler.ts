import type { NextFunction, Request, Response } from "express";
import httpStatus from "http-status";
import { MulterError } from "multer";
import { ZodError } from "zod";
import config from "../config";
import { AppError } from "../errors/AppError";
import { Prisma } from "../generated/prisma/client";

type TErrorSource = {
  path: string;
  message: string;
};

// Errors from Express's body parser (bad JSON, body too large) carry a status
// and expose: true, which means their message is safe to show the client.
type THttpError = Error & {
  status?: number;
  expose?: boolean;
};

// Database errors that are the request's fault, not ours. Services catch the
// ones that need their own wording; this covers the rest.
const PRISMA_ERRORS: Record<string, { statusCode: number; message: string }> = {
  P2002: { statusCode: httpStatus.CONFLICT, message: "This already exists" },
  P2003: {
    statusCode: httpStatus.BAD_REQUEST,
    message: "Something you selected no longer exists. Choose again.",
  },
  P2025: {
    statusCode: httpStatus.CONFLICT,
    message: "This was just changed by someone else. Refresh and try again.",
  },
};

// Multer throws a plain Error when the upload itself is cut off or malformed.
const BAD_UPLOAD =
  /^(Unexpected end of form|Malformed part header|Multipart: )/;

export const globalErrorHandler = (
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
) => {
  const isProduction = config.node_env === "production";
  const error: THttpError = err instanceof Error ? err : new Error(String(err));

  let statusCode: number = httpStatus.INTERNAL_SERVER_ERROR;
  // An unexpected error's message can leak internals (SQL, file paths), so hide it in production.
  let message = isProduction ? "Internal server error" : error.message;
  let errors: TErrorSource[] = [];

  if (error instanceof ZodError) {
    statusCode = httpStatus.BAD_REQUEST;
    message = "Validation failed";
    errors = error.issues.map((issue) => ({
      path: issue.path.map(String).join("."),
      message: issue.message,
    }));
  } else if (error instanceof MulterError) {
    // Upload problems (file too large, too many files, unexpected field) are the client's fault.
    statusCode = httpStatus.BAD_REQUEST;
    message =
      error.code === "LIMIT_FILE_SIZE"
        ? "Photo must be 1 MB or smaller"
        : error.code === "LIMIT_FILE_COUNT"
          ? "Too many photos"
          : error.message;
    errors = [{ path: error.field ?? "file", message }];
  } else if (error instanceof AppError) {
    statusCode = error.statusCode;
    message = error.message;
  } else if (
    err instanceof Prisma.PrismaClientKnownRequestError &&
    PRISMA_ERRORS[err.code]
  ) {
    ({ statusCode, message } = PRISMA_ERRORS[err.code]!);
  } else if (BAD_UPLOAD.test(error.message)) {
    statusCode = httpStatus.BAD_REQUEST;
    message = "The upload is incomplete. Please try again.";
  } else if (error.expose && error.status) {
    statusCode = error.status;
    message = error.message;
  }

  if (statusCode >= 500) {
    console.error(err);
  }

  res.status(statusCode).json({
    success: false,
    statusCode,
    message,
    errors,
    ...(isProduction ? {} : { stack: error.stack }),
  });
};
