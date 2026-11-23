import httpStatus from "http-status";
import multer from "multer";
import { AppError } from "../errors/AppError";

const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];

// Memory storage: Vercel's disk is read-only (see lib/cloudinary.ts).
// 1 MB per photo keeps even 3 photos under Vercel's ~4.5 MB request limit.
const imageOptions = (files: number): multer.Options => ({
  storage: multer.memoryStorage(),
  limits: { fileSize: 1024 * 1024, files },
  fileFilter: (_req, file, cb) => {
    if (IMAGE_TYPES.includes(file.mimetype)) return cb(null, true);
    cb(
      new AppError(
        httpStatus.BAD_REQUEST,
        "Photo must be a JPG, PNG or WebP image",
      ),
    );
  },
});

// One profile photo.
export const imageUpload = multer(imageOptions(1));

// Venue photos: up to 3 per request.
export const MAX_VENUE_PHOTOS = 3;
export const photosUpload = multer(imageOptions(MAX_VENUE_PHOTOS));

// Owner application: one trade licence image plus 1-3 venue photos.
export const applicationUpload = multer(
  imageOptions(1 + MAX_VENUE_PHOTOS),
).fields([
  { name: "tradeLicense", maxCount: 1 },
  { name: "photos", maxCount: MAX_VENUE_PHOTOS },
]);
