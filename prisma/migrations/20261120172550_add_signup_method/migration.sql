-- CreateEnum
CREATE TYPE "SignupMethod" AS ENUM ('EMAIL', 'GOOGLE', 'INVITED');

-- Add the column as nullable first, so existing rows don't break the migration.
ALTER TABLE "users" ADD COLUMN "signupMethod" "SignupMethod";

-- Backfill existing users: owners and admins were created for them; players
-- with a Google id but no password came from Google; everyone else used email.
UPDATE "users" SET "signupMethod" = CASE
  WHEN "role" IN ('OWNER', 'ADMIN') THEN 'INVITED'::"SignupMethod"
  WHEN "googleId" IS NOT NULL AND "password" IS NULL THEN 'GOOGLE'::"SignupMethod"
  ELSE 'EMAIL'::"SignupMethod"
END;

-- Now every row has a value, so it can become required.
ALTER TABLE "users" ALTER COLUMN "signupMethod" SET NOT NULL;
