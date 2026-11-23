import type { Request, Response } from "express";
import httpStatus from "http-status";
import config from "../../config";
import { catchAsync } from "../../utils/catchAsync";
import { sendResponse } from "../../utils/sendResponse";
import { paymentService } from "./payment.service";
import type { TPaymentList } from "./payment.validation";

// SSLCommerz posts form fields; anything missing is just undefined.
const field = (req: Request, name: string) => {
  const value = req.body?.[name];
  return typeof value === "string" ? value : undefined;
};

const toWeb = (path: string, params: Record<string, string | undefined>) => {
  const query = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v) query.set(k, v);
  return `${config.client_url}${path}?${query}`;
};

const initiate = catchAsync(async (req: Request, res: Response) => {
  sendResponse(res, {
    statusCode: httpStatus.OK,
    message: "Payment started. Continue on the SSLCommerz page.",
    data: await paymentService.initiate(req.user!.id, req.body.bookingId),
  });
});

// The browser comes back here (a form POST from the gateway page). Validate,
// then send it to the web app. 303 turns the POST into a GET.
const success = catchAsync(async (req: Request, res: Response) => {
  const result = await paymentService.confirm(
    field(req, "tran_id"),
    field(req, "val_id"),
  );
  res.redirect(
    httpStatus.SEE_OTHER,
    result.ok
      ? toWeb("/payment/success", { tranId: result.tranId })
      : toWeb("/payment/cancel", { tranId: result.tranId, reason: "failed" }),
  );
});

const fail = catchAsync(async (req: Request, res: Response) => {
  const tranId = field(req, "tran_id");
  await paymentService.markUnpaid(tranId, "FAILED");
  res.redirect(
    httpStatus.SEE_OTHER,
    toWeb("/payment/cancel", { tranId, reason: "failed" }),
  );
});

const cancel = catchAsync(async (req: Request, res: Response) => {
  const tranId = field(req, "tran_id");
  await paymentService.markUnpaid(tranId, "CANCELLED");
  res.redirect(
    httpStatus.SEE_OTHER,
    toWeb("/payment/cancel", { tranId, reason: "cancelled" }),
  );
});

// Server-to-server notice from SSLCommerz. It doesn't depend on the player's
// browser coming back, so it's the source of truth. Always answers 200.
const ipn = catchAsync(async (req: Request, res: Response) => {
  const tranId = field(req, "tran_id");
  const status = field(req, "status");
  if (status === "VALID") {
    await paymentService.confirm(tranId, field(req, "val_id"));
  } else if (status === "FAILED" || status === "CANCELLED") {
    await paymentService.markUnpaid(tranId, status);
  }
  sendResponse(res, {
    statusCode: httpStatus.OK,
    message: "IPN received",
    data: null,
  });
});

const listMine = catchAsync(async (req: Request, res: Response) => {
  const { data, meta } = await paymentService.listMine(
    req.user!.id,
    req.validatedQuery as TPaymentList,
  );
  sendResponse(res, {
    statusCode: httpStatus.OK,
    message: "Your payments",
    data,
    meta,
  });
});

const listAll = catchAsync(async (req: Request, res: Response) => {
  const { data, meta } = await paymentService.listAll(
    req.validatedQuery as TPaymentList,
  );
  sendResponse(res, {
    statusCode: httpStatus.OK,
    message: "Payments",
    data,
    meta,
  });
});

const getByTranId = catchAsync(async (req: Request, res: Response) => {
  sendResponse(res, {
    statusCode: httpStatus.OK,
    message: "Payment retrieved",
    data: await paymentService.getByTranId(
      req.params.tranId as string,
      req.user!.id,
    ),
  });
});

export const paymentController = {
  initiate,
  success,
  fail,
  cancel,
  ipn,
  listMine,
  listAll,
  getByTranId,
};
