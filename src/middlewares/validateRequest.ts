import type { NextFunction, Request, Response } from "express";
import httpStatus from "http-status";
import type { ZodType } from "zod";
import { AppError } from "../errors/AppError";
import { catchAsync } from "../utils/catchAsync";

export type RequestSchema = {
  body?: ZodType;
  params?: ZodType;
  query?: ZodType;
};

// Express 5 makes req.query read-only, so the parsed query goes on req.validatedQuery.
declare global {
  namespace Express {
    interface Request {
      validatedQuery?: Record<string, unknown>;
    }
  }
}

// .parse throws a ZodError listing every failing field; globalErrorHandler formats it.
export const validateRequest = (schema: RequestSchema) => {
  return catchAsync(
    async (req: Request, _res: Response, next: NextFunction) => {
      // PostgreSQL can't store the NUL character: refuse it here for every
      // endpoint. (JSON.stringify writes it as the 6 characters \u0000.)
      if (JSON.stringify([req.body, req.query]).includes("\\u0000")) {
        throw new AppError(
          httpStatus.BAD_REQUEST,
          "The text contains a character that isn't allowed",
        );
      }
      if (schema.body) {
        req.body = schema.body.parse(req.body);
      }
      if (schema.params) {
        req.params = schema.params.parse(req.params) as typeof req.params;
      }
      if (schema.query) {
        req.validatedQuery = schema.query.parse(req.query) as Record<
          string,
          unknown
        >;
      }
      next();
    },
  );
};
