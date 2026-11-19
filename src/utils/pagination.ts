export type PaginationQuery = {
  page?: unknown;
  limit?: unknown;
  sortBy?: unknown;
  sortOrder?: unknown;
};

const DEFAULT_LIMIT = 10;
const MAX_LIMIT = 100;

// Query values arrive as strings; anything that is not a positive whole number falls back.
const toPositiveInt = (value: unknown, fallback: number) => {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : fallback;
};

export const getPaginationParams = (query: PaginationQuery) => {
  const page = toPositiveInt(query.page, 1);
  const limit = Math.min(toPositiveInt(query.limit, DEFAULT_LIMIT), MAX_LIMIT);
  const skip = (page - 1) * limit;
  // Each module's Zod query schema whitelists its own sortBy values.
  const sortBy =
    typeof query.sortBy === "string" && query.sortBy
      ? query.sortBy
      : "createdAt";
  const sortOrder: "asc" | "desc" = query.sortOrder === "asc" ? "asc" : "desc";

  return { page, limit, skip, sortBy, sortOrder };
};
