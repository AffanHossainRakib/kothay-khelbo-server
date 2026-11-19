import type { Request, Response } from "express";
import httpStatus from "http-status";
import config from "../../config";
import { sendResponse } from "../../utils/sendResponse";

const getHealth = (_req: Request, res: Response) => {
  sendResponse(res, {
    statusCode: httpStatus.OK,
    message: "Kothay Khelbo API is healthy",
    data: {
      status: "ok",
      environment: config.node_env,
      uptime: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
    },
  });
};

export const healthController = { getHealth };
