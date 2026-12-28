ALTER TABLE "users"
    ADD COLUMN "avatarUrl" TEXT,
    ADD COLUMN "avatarPublicId" TEXT,
    ADD COLUMN "showEmail" BOOLEAN NOT NULL DEFAULT true,
    ADD COLUMN "showTelegram" BOOLEAN NOT NULL DEFAULT true;
