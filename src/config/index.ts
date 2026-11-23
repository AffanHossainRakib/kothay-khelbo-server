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
  contact_inbox: process.env.CONTACT_INBOX,
  google_client_id: process.env.GOOGLE_CLIENT_ID,
  cloudinary_cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  cloudinary_api_key: process.env.CLOUDINARY_API_KEY,
  cloudinary_api_secret: process.env.CLOUDINARY_API_SECRET,
  // Shared with the web app: proves a request comes from our Next.js server,
  // so its x-client-ip header (the real visitor) can be trusted for rate limits.
  internal_api_secret: process.env.INTERNAL_API_SECRET,
  // Vercel Cron sends it as "Authorization: Bearer <CRON_SECRET>".
  cron_secret: process.env.CRON_SECRET,
  // SSLCommerz (sandbox unless SSLCZ_IS_LIVE=true).
  sslcz_store_id: process.env.SSLCZ_STORE_ID,
  sslcz_store_password: process.env.SSLCZ_STORE_PASSWORD,
  sslcz_is_live: process.env.SSLCZ_IS_LIVE === "true",
  // This API's public URL. SSLCommerz posts its callbacks here, so locally it
  // is the cloudflared tunnel URL.
  server_url: process.env.SERVER_URL,
  // Tests run without Redis-backed limiters (NODE_ENV=test).
  rate_limit_enabled: process.env.NODE_ENV !== "test",
};
