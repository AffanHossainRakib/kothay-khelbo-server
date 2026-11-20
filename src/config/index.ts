import "dotenv/config";
import type { SignOptions } from "jsonwebtoken";

export default {
  node_env: process.env.NODE_ENV || "development",
  port: Number(process.env.PORT) || 5000,
  database_url: process.env.DATABASE_URL,
  client_url: process.env.CLIENT_URL,
  jwt_access_secret: process.env.JWT_ACCESS_SECRET!,
  jwt_refresh_secret: process.env.JWT_REFRESH_SECRET!,
  jwt_access_expires_in: process.env
    .JWT_ACCESS_EXPIRES_IN as SignOptions["expiresIn"],
  jwt_refresh_expires_in: process.env
    .JWT_REFRESH_EXPIRES_IN as SignOptions["expiresIn"],
  bcrypt_salt_rounds: Number(process.env.BCRYPT_SALT_ROUNDS),
  redis_url: process.env.REDIS_URL,
  smtp_user: process.env.SMTP_USER,
  smtp_pass: process.env.SMTP_PASS,
  google_client_id: process.env.GOOGLE_CLIENT_ID,
};
