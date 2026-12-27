-- Keep the earliest open case when older parallel requests created duplicates.
DELETE FROM "CouncilCase" duplicate
USING "CouncilCase" keep
WHERE duplicate."studentId" = keep."studentId"
  AND duplicate."status" = 'OPEN'
  AND keep."status" = 'OPEN'
  AND (
    duplicate."createdAt" > keep."createdAt"
    OR (duplicate."createdAt" = keep."createdAt" AND duplicate."id" > keep."id")
  );

-- Only one open council case is allowed per student, even under concurrent requests.
CREATE UNIQUE INDEX "CouncilCase_open_studentId_key"
ON "CouncilCase"("studentId")
WHERE "status" = 'OPEN';
