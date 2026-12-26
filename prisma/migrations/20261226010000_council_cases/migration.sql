-- Attendance risk / school council (ŞÖK) cases for the manager.
CREATE TYPE "CouncilCaseStatus" AS ENUM ('OPEN', 'RESOLVED');

CREATE TABLE "CouncilCase" (
    "id" UUID NOT NULL,
    "studentId" UUID NOT NULL,
    "reason" TEXT NOT NULL,
    "status" "CouncilCaseStatus" NOT NULL DEFAULT 'OPEN',
    "decision" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CouncilCase_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "CouncilCase_studentId_idx" ON "CouncilCase"("studentId");
CREATE INDEX "CouncilCase_status_idx" ON "CouncilCase"("status");

ALTER TABLE "CouncilCase"
ADD CONSTRAINT "CouncilCase_studentId_fkey"
FOREIGN KEY ("studentId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
