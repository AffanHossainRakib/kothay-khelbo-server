import type { NextFunction, Request, Response } from "express";
import httpStatus from "http-status";
import { AppError } from "../errors/AppError";

// Multipart forms can't hold nested objects, so the payload arrives as JSON
// text in a `data` part next to the files. This turns it back into req.body
// (other text parts, like an applicationToken, stay readable on `req.textParts`).
declare global {
  namespace Express {
    interface Request {
      textParts?: Record<string, string>;
    }
  }
}

export const parseDataPart = (
  req: Request,
  _res: Response,
  next: NextFunction,
) => {
  const { data, ...rest } = (req.body ?? {}) as Record<string, string>;
  try {
    req.body = JSON.parse(data ?? "");
  } catch {
    throw new AppError(
      httpStatus.BAD_REQUEST,
      "Send the form as JSON in a 'data' form field",
    );
  }
  req.textParts = rest;
  next();
};
