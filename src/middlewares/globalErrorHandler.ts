import type { NextFunction, Request, Response } from "express";
import httpStatus from "http-status";
import { MulterError } from "multer";
import { ZodError } from "zod";
import config from "../config";
import { AppError } from "../errors/AppError";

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
