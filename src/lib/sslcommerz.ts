import httpStatus from "http-status";
import config from "../config";
import { AppError } from "../errors/AppError";

// SSLCommerz needs only two calls, so plain fetch instead of an SDK:
// 1. initSession: start a payment, get the gateway page URL for the browser.
// 2. validatePayment: ask SSLCommerz whether a val_id is a real, finished payment.
const BASE = config.sslcz_is_live
  ? "https://securepay.sslcommerz.com"
  : "https://sandbox.sslcommerz.com";

export type TSessionInput = {
  tranId: string;
  bookingId: string;
  amount: number;
  productName: string;
  customer: { name: string; email: string; phone: string };
};

export const initSession = async (input: TSessionInput) => {
  const callback = (path: string) =>
    `${config.server_url}/api/v1/payments/${path}`;
  const body = new URLSearchParams({
    store_id: config.sslcz_store_id ?? "",
    store_passwd: config.sslcz_store_password ?? "",
    total_amount: String(input.amount),
    currency: "BDT",
    tran_id: input.tranId,
    success_url: callback("success"),
    fail_url: callback("fail"),
    cancel_url: callback("cancel"),
    ipn_url: callback("ipn"),
    cus_name: input.customer.name,
    cus_email: input.customer.email,
    cus_phone: input.customer.phone,
    cus_add1: "Dhaka",
    cus_city: "Dhaka",
    cus_country: "Bangladesh",
    shipping_method: "NO",
    product_name: input.productName,
    product_category: "Turf booking",
    // Free field: comes back in the validation answer (see payment.service.ts).
    value_a: input.bookingId,
    product_profile: "non-physical-goods",
  });
  const res = await fetch(`${BASE}/gwprocess/v4/api.php`, {
    method: "POST",
    body,
    signal: AbortSignal.timeout(15_000),
  });
  const data = (await res.json().catch(() => null)) as {
    status?: string;
    failedreason?: string;
    GatewayPageURL?: string;
  } | null;
  if (data?.status !== "SUCCESS" || !data.GatewayPageURL) {
    throw new AppError(
      httpStatus.BAD_GATEWAY,
      `The payment gateway refused the request${data?.failedreason ? `: ${data.failedreason}` : ""}. Try again in a minute.`,
    );
  }
  return data.GatewayPageURL;
};

// What the validation API returns (only the fields we use are typed).
export type TValidation = {
  status: string; // VALID, VALIDATED (already checked before) or INVALID_TRANSACTION
  tran_id?: string;
  val_id?: string;
  amount?: string; // "4800.00"
  currency?: string;
  bank_tran_id?: string;
  card_type?: string;
  value_a?: string; // our booking id
  [key: string]: unknown;
};

export const validatePayment = async (valId: string) => {
  const query = new URLSearchParams({
    val_id: valId,
    store_id: config.sslcz_store_id ?? "",
    store_passwd: config.sslcz_store_password ?? "",
    format: "json",
  });
  const res = await fetch(
    `${BASE}/validator/api/validationserverAPI.php?${query}`,
    { signal: AbortSignal.timeout(15_000) },
  );
  return ((await res.json().catch(() => null)) ?? {
    status: "INVALID_RESPONSE",
  }) as TValidation;
};
