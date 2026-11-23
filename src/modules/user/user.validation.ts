import { z } from "zod";
import { email, name, phone } from "../auth/auth.validation";

// Both optional: the same endpoint saves the details form (JSON) and the photo
// (multipart, maybe with no other field). "Nothing to update" is checked in the
// service, because only it can see the uploaded file.
const updateMe = z.object({
  name: name.optional(),
  phone: phone.optional(),
});

// POST /users/admins: the new admin gets a temporary password by email.
const createAdmin = z.object({ name, email, phone: phone.optional() });

const ROLES = ["PLAYER", "OWNER", "ADMIN"] as const;
const STATUSES = ["ACTIVE", "SUSPENDED"] as const;

// GET /users (admin)
const list = z.object({
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(50).optional(),
  searchTerm: z.string().trim().max(100).optional(),
  role: z.enum(ROLES).optional(),
  status: z.enum(STATUSES).optional(),
  sortBy: z.enum(["createdAt", "email"]).optional(),
  sortOrder: z.enum(["asc", "desc"]).optional(),
});

const setStatus = z.object({ status: z.enum(STATUSES) });
const setRole = z.object({ role: z.enum(ROLES) });
const idParams = z.object({ id: z.uuid("Invalid id") });

export type TUserList = z.infer<typeof list>;
export type TUpdateMePayload = z.infer<typeof updateMe>;
export type TCreateAdminPayload = z.infer<typeof createAdmin>;

export const userValidation = {
  updateMe,
  createAdmin,
  list,
  setStatus,
  setRole,
  idParams,
};
