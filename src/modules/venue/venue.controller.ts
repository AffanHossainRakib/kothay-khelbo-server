import type { Request, Response } from "express";
import httpStatus from "http-status";
import { catchAsync } from "../../utils/catchAsync";
import { sendResponse } from "../../utils/sendResponse";
import { venueService } from "./venue.service";
import type { TVenueAdminList, TVenueSearch } from "./venue.validation";

const files = (req: Request) => req.files as Express.Multer.File[] | undefined;

const search = catchAsync(async (req: Request, res: Response) => {
  const { data, meta, hit } = await venueService.search(
    req.validatedQuery as TVenueSearch,
  );
  // Shows whether Redis answered (HIT) or the database did (MISS).
  res.setHeader("X-Cache", hit ? "HIT" : "MISS");
  console.log(`GET /venues cache ${hit ? "HIT" : "MISS"}`);
  sendResponse(res, {
    statusCode: httpStatus.OK,
    message: "Venues retrieved",
    data,
    meta,
  });
});

const getPublic = catchAsync(async (req: Request, res: Response) => {
  sendResponse(res, {
    statusCode: httpStatus.OK,
    message: "Venue retrieved",
    data: await venueService.getPublic(req.params.id as string),
  });
});

const getMine = catchAsync(async (req: Request, res: Response) => {
  sendResponse(res, {
    statusCode: httpStatus.OK,
    message: "Your venues retrieved",
    data: await venueService.getMine(req.user!.id),
  });
});

const getMineById = catchAsync(async (req: Request, res: Response) => {
  sendResponse(res, {
    statusCode: httpStatus.OK,
    message: "Venue retrieved",
    data: await venueService.getMineById(req.params.id as string, req.user!.id),
  });
});

const adminList = catchAsync(async (req: Request, res: Response) => {
  const { data, meta } = await venueService.adminList(
    req.validatedQuery as TVenueAdminList,
  );
  sendResponse(res, {
    statusCode: httpStatus.OK,
    message: "Venues retrieved",
    data,
    meta,
  });
});

const create = catchAsync(async (req: Request, res: Response) => {
  sendResponse(res, {
    statusCode: httpStatus.CREATED,
    message: "Venue submitted. It goes live once an admin approves it.",
    data: await venueService.create(req.user!.id, req.body, files(req)),
  });
});

const update = catchAsync(async (req: Request, res: Response) => {
  sendResponse(res, {
    statusCode: httpStatus.OK,
    message: "Venue updated",
    data: await venueService.update(
      req.params.id as string,
      req.user!.id,
      req.body,
    ),
  });
});

const replacePhotos = catchAsync(async (req: Request, res: Response) => {
  sendResponse(res, {
    statusCode: httpStatus.OK,
    message: "Photos updated",
    data: await venueService.replacePhotos(
      req.params.id as string,
      req.user!.id,
      files(req),
    ),
  });
});

const remove = catchAsync(async (req: Request, res: Response) => {
  sendResponse(res, {
    statusCode: httpStatus.OK,
    message: "Venue deleted",
    data: await venueService.remove(req.params.id as string, req.user!.id),
  });
});

const setApproval = catchAsync(async (req: Request, res: Response) => {
  const venue = await venueService.setApproval(
    req.params.id as string,
    req.user!.id,
    req.body,
  );
  sendResponse(res, {
    statusCode: httpStatus.OK,
    message: venue.status === "APPROVED" ? "Venue approved" : "Venue rejected",
    data: venue,
  });
});

export const venueController = {
  search,
  getPublic,
  getMine,
  getMineById,
  adminList,
  create,
  update,
  replacePhotos,
  remove,
  setApproval,
};
