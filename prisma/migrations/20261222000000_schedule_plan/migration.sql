-- US-05: schedule plan/status so a draft can be edited and published atomically.
CREATE TYPE "ScheduleStatus" AS ENUM ('DRAFT', 'PUBLISHED');

CREATE TABLE "SchedulePlan" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "status" "ScheduleStatus" NOT NULL DEFAULT 'DRAFT',
    "publishedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SchedulePlan_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "SchedulePlan_name_key" ON "SchedulePlan"("name");

ALTER TABLE "ScheduleSlot" ADD COLUMN "planId" UUID;

-- Existing schedule rows (if any) belong to the default plan.
INSERT INTO "SchedulePlan" ("id", "name", "status", "createdAt", "updatedAt")
VALUES ('00000000-0000-4000-8000-000000000001', 'Default Schedule', 'DRAFT', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
ON CONFLICT ("name") DO NOTHING;

UPDATE "ScheduleSlot"
SET "planId" = (SELECT "id" FROM "SchedulePlan" WHERE "name" = 'Default Schedule' LIMIT 1)
WHERE "planId" IS NULL;

ALTER TABLE "ScheduleSlot" ALTER COLUMN "planId" SET NOT NULL;

ALTER TABLE "ScheduleSlot"
ADD CONSTRAINT "ScheduleSlot_planId_fkey"
FOREIGN KEY ("planId") REFERENCES "SchedulePlan"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE INDEX "ScheduleSlot_planId_dayOfWeek_idx" ON "ScheduleSlot"("planId", "dayOfWeek");
