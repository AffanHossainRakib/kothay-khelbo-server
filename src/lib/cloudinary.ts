import { v2 as cloudinary, type UploadApiResponse } from "cloudinary";
import httpStatus from "http-status";
import config from "../config";
import { AppError } from "../errors/AppError";

cloudinary.config({
  cloud_name: config.cloudinary_cloud_name,
  api_key: config.cloudinary_api_key,
  api_secret: config.cloudinary_api_secret,
  secure: true,
});

// Vercel's disk is read-only, so files never touch it: Multer keeps the upload
// in memory and this streams the buffer straight to Cloudinary.
export const uploadImage = (buffer: Buffer, folder: string) =>
  new Promise<{ url: string; publicId: string }>((resolve, reject) => {
    cloudinary.uploader
      .upload_stream(
        { folder: `kothay-khelbo/${folder}`, resource_type: "image" },
        (error, result?: UploadApiResponse) => {
          if (error || !result) {
            console.error("Cloudinary upload failed:", error);
            // 400 = Cloudinary read the file and it isn't an image.
            return reject(
              error?.http_code === 400
                ? new AppError(
                    httpStatus.BAD_REQUEST,
                    "That file isn't a valid image",
                  )
                : new AppError(
                    httpStatus.BAD_GATEWAY,
                    "Photo upload failed. Please try again.",
                  ),
            );
          }
          resolve({ url: result.secure_url, publicId: result.public_id });
        },
      )
      .end(buffer);
  });

// Called after the database already points at the new file. If deleting the old
// one fails, the user's request still succeeds: an orphan file is harmless.
export const deleteImage = async (publicId: string) => {
  try {
    await cloudinary.uploader.destroy(publicId);
  } catch (error) {
    console.error(`Cloudinary delete of ${publicId} failed:`, error);
  }
};
