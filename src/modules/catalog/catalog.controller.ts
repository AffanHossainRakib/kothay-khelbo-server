import type { Request, Response } from "express";
import httpStatus from "http-status";
import { catchAsync } from "../../utils/catchAsync";
import { sendResponse } from "../../utils/sendResponse";
import { catalogService, type TCatalogKind } from "./catalog.service";

// One controller per kind, so routes read like any other module.
const makeController = (kind: TCatalogKind) => {
  const name = kind === "area" ? "Area" : "Sport";
  return {
    list: catchAsync(async (_req: Request, res: Response) => {
      sendResponse(res, {
        statusCode: httpStatus.OK,
        message: `${name}s retrieved`,
        data: await catalogService.list(kind),
      });
    }),
    create: catchAsync(async (req: Request, res: Response) => {
      sendResponse(res, {
        statusCode: httpStatus.CREATED,
        message: `${name} created`,
        data: await catalogService.create(kind, req.body),
      });
    }),
    update: catchAsync(async (req: Request, res: Response) => {
      sendResponse(res, {
        statusCode: httpStatus.OK,
        message: `${name} updated`,
        data: await catalogService.update(
          kind,
          req.params.id as string,
          req.body,
        ),
      });
    }),
    remove: catchAsync(async (req: Request, res: Response) => {
      sendResponse(res, {
        statusCode: httpStatus.OK,
        message: `${name} deleted`,
        data: await catalogService.remove(kind, req.params.id as string),
      });
    }),
  };
};

export const areaController = makeController("area");
export const sportController = makeController("sport");
