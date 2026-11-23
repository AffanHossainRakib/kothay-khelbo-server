// "Box Cricket" → "box-cricket". Used for area and sport URLs (?sport=box-cricket).
export const toSlug = (name: string) =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
