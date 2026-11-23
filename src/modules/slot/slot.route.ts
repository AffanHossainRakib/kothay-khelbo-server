import { Router } from "express";
import { auth } from "../../middlewares/auth";
import { validateRequest } from "../../middlewares/validateRequest";
import { slotController } from "./slot.controller";
import { slotValidation as v } from "./slot.validation";

// Mounted on /fields (slots and blocks of a field) and /blocks (one block).
export const fieldSlotRoutes = Router();
const idParams = { params: v.idParams };

fieldSlotRoutes.get(
  "/:id/slots",
  validateRequest({ ...idParams, query: v.slotsQuery }),
  slotController.listSlots,
);
fieldSlotRoutes.get(
  "/:id/blocks",
  auth("OWNER"),
  validateRequest({ ...idParams, query: v.blocksQuery }),
  slotController.listBlocks,
);
fieldSlotRoutes.post(
  "/:id/blocks",
  auth("OWNER"),
  validateRequest({ ...idParams, body: v.blockCreate }),
  slotController.createBlock,
);

export const blockRoutes = Router();
blockRoutes.delete(
  "/:id",
  auth("OWNER"),
  validateRequest(idParams),
  slotController.deleteBlock,
);
