-- AlterTable
ALTER TABLE "users" ADD COLUMN     "access_paused" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "staff_role_id" UUID;

-- CreateTable
CREATE TABLE "staff_roles" (
    "id" UUID NOT NULL,
    "name" VARCHAR(40) NOT NULL,
    "permissions" JSONB NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "staff_roles_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "staff_roles_name_key" ON "staff_roles"("name");

-- CreateIndex
CREATE INDEX "users_staff_role_id_idx" ON "users"("staff_role_id");

-- AddForeignKey
ALTER TABLE "users" ADD CONSTRAINT "users_staff_role_id_fkey" FOREIGN KEY ("staff_role_id") REFERENCES "staff_roles"("id") ON DELETE SET NULL ON UPDATE CASCADE;

