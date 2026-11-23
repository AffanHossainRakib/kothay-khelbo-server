import type { Request, Response } from "express";
import httpStatus from "http-status";
import { catchAsync } from "../../utils/catchAsync";
import { sendResponse } from "../../utils/sendResponse";
import { userService } from "./user.service";
import type { TUserList } from "./user.validation";

const getMe = catchAsync(async (req: Request, res: Response) => {
  const user = await userService.getMe(req.user!.id);
  sendResponse(res, {
    statusCode: httpStatus.OK,
    message: "Profile retrieved",
    data: user,
  });
});

const updateMe = catchAsync(async (req: Request, res: Response) => {
  const user = await userService.updateMe(req.user!.id, req.body, req.file);
  sendResponse(res, {
    statusCode: httpStatus.OK,
    message: "Profile updated",
    data: user,
  });
});

const createAdmin = catchAsync(async (req: Request, res: Response) => {
  sendResponse(res, {
    statusCode: httpStatus.CREATED,
    message: "Admin created. The login details were emailed to them.",
    data: await userService.createAdmin(req.user!.id, req.body),
  });
});

const list = catchAsync(async (req: Request, res: Response) => {
  const { data, meta } = await userService.list(
    req.validatedQuery as TUserList,
  );
  sendResponse(res, {
    statusCode: httpStatus.OK,
    message: "Users",
    data,
    meta,
  });
});

const getById = catchAsync(async (req: Request, res: Response) => {
  sendResponse(res, {
    statusCode: httpStatus.OK,
    message: "User retrieved",
    data: await userService.getById(req.params.id as string),
  });
});

const setStatus = catchAsync(async (req: Request, res: Response) => {
  const user = await userService.setStatus(
    req.params.id as string,
    req.user!.id,
    req.body.status,
  );
  sendResponse(res, {
    statusCode: httpStatus.OK,
    message: user.status === "SUSPENDED" ? "User suspended" : "User activated",
    data: user,
  });
});

const setRole = catchAsync(async (req: Request, res: Response) => {
  sendResponse(res, {
    statusCode: httpStatus.OK,
    message: "Role changed",
    data: await userService.setRole(
      req.params.id as string,
      req.user!.id,
      req.body.role,
    ),
  });
});

export const userController = {
  list,
  getById,
  setStatus,
  setRole,
  getMe,
  updateMe,
  createAdmin,
};
