ALTER TABLE "users" ADD COLUMN "resetHash" TEXT,
                    ADD COLUMN "resetExpiresAt" TIMESTAMP(3);

CREATE UNIQUE INDEX "users_resetHash_key" ON "users"("resetHash");
