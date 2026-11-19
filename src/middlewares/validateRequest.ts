import type { NextFunction, Request, Response } from "express";
import type { ZodType } from "zod";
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
