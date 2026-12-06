-- CreateTable
CREATE TABLE "media_files" (
    "id" UUID NOT NULL,
    "path" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "folder" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "alt" TEXT,
    "bytes" INTEGER NOT NULL,
    "width" INTEGER,
    "height" INTEGER,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "media_files_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "media_files_path_key" ON "media_files"("path");

-- CreateIndex
CREATE INDEX "media_files_kind_created_at_idx" ON "media_files"("kind", "created_at");

-- CreateIndex
CREATE INDEX "media_files_created_at_idx" ON "media_files"("created_at");

