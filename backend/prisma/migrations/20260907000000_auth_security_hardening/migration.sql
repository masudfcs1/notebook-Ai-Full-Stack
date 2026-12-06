-- Existing sessions intentionally become invalid after this deployment because
-- the application now looks up HMAC digests instead of raw refresh tokens.
DELETE FROM "refresh_tokens";

-- These indexes are redundant with a unique constraint or the composite session index.
DROP INDEX IF EXISTS "refresh_tokens_token_idx";
DROP INDEX IF EXISTS "refresh_tokens_userId_idx";

CREATE TYPE "OneTimeTokenType" AS ENUM (
    'EMAIL_VERIFICATION',
    'PASSWORD_RESET',
    'OTP'
);

CREATE TABLE "one_time_tokens" (
    "id" SERIAL NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "type" "OneTimeTokenType" NOT NULL,
    "userId" INTEGER NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "consumedAt" TIMESTAMP(3),
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "one_time_tokens_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "one_time_tokens_tokenHash_key"
ON "one_time_tokens"("tokenHash");

CREATE INDEX "one_time_tokens_userId_type_consumedAt_expiresAt_idx"
ON "one_time_tokens"("userId", "type", "consumedAt", "expiresAt");

CREATE INDEX "one_time_tokens_expiresAt_idx"
ON "one_time_tokens"("expiresAt");

ALTER TABLE "one_time_tokens"
ADD CONSTRAINT "one_time_tokens_userId_fkey"
FOREIGN KEY ("userId") REFERENCES "users"("id")
ON DELETE CASCADE ON UPDATE CASCADE;
