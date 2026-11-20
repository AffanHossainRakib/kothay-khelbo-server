import type { Response } from "express";

type TMeta = {
  page: number;
  limit: number;
  total: number;
};

type TResponseData<T> = {
  statusCode: number;
  message: string;
  data: T;
  meta?: TMeta;
};

// Success shape from the shared API contract. Errors go through globalErrorHandler.
export const sendResponse = <T>(res: Response, payload: TResponseData<T>) => {
  res.status(payload.statusCode).json({
    success: true,
    statusCode: payload.statusCode,
    message: payload.message,
    data: payload.data,
    meta: payload.meta,
  });
};
