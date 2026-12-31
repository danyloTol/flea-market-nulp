-- CreateTable
CREATE TABLE "media_assets" (
    "publicId" TEXT NOT NULL,
    "cloud" TEXT NOT NULL,
    "folder" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "url" TEXT,
    "avatar" BOOLEAN NOT NULL,
    "consumed" BOOLEAN NOT NULL DEFAULT false,
    "dueAt" TIMESTAMP(3) NOT NULL,
    "productId" TEXT,
    "avatarOfId" TEXT,

    CONSTRAINT "media_assets_pkey" PRIMARY KEY ("publicId")
);

-- CreateIndex
CREATE UNIQUE INDEX "media_assets_url_key" ON "media_assets"("url");

-- CreateIndex
CREATE UNIQUE INDEX "media_assets_avatarOfId_key" ON "media_assets"("avatarOfId");

-- CreateIndex
CREATE INDEX "media_assets_productId_idx" ON "media_assets"("productId");

-- CreateIndex
CREATE INDEX "media_assets_cloud_folder_dueAt_idx" ON "media_assets"("cloud", "folder", "dueAt");

-- AddForeignKey
ALTER TABLE "media_assets" ADD CONSTRAINT "media_assets_productId_fkey" FOREIGN KEY ("productId") REFERENCES "products"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "media_assets" ADD CONSTRAINT "media_assets_avatarOfId_fkey" FOREIGN KEY ("avatarOfId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
