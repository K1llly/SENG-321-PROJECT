-- CreateTable
CREATE TABLE "MockExamTemplate" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "wrongPenaltyRatio" INTEGER NOT NULL DEFAULT 4,
    "createdById" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MockExamTemplate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MockExamTemplateSection" (
    "id" UUID NOT NULL,
    "templateId" UUID NOT NULL,
    "subject" TEXT NOT NULL,
    "questionCount" INTEGER NOT NULL,
    "position" INTEGER NOT NULL,

    CONSTRAINT "MockExamTemplateSection_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MockExamSession" (
    "id" UUID NOT NULL,
    "templateId" UUID NOT NULL,
    "classroomId" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "examDate" DATE NOT NULL,
    "affectsFinalGrade" BOOLEAN NOT NULL DEFAULT false,
    "createdById" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MockExamSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MockExamResult" (
    "id" UUID NOT NULL,
    "sessionId" UUID NOT NULL,
    "enrollmentId" UUID NOT NULL,
    "sectionId" UUID NOT NULL,
    "correct" INTEGER NOT NULL,
    "wrong" INTEGER NOT NULL,
    "blank" INTEGER NOT NULL,
    "net" DOUBLE PRECISION NOT NULL,
    "enteredById" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MockExamResult_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "MockExamTemplate_name_key" ON "MockExamTemplate"("name");

-- CreateIndex
CREATE INDEX "MockExamTemplateSection_templateId_position_idx" ON "MockExamTemplateSection"("templateId", "position");

-- CreateIndex
CREATE UNIQUE INDEX "MockExamTemplateSection_templateId_subject_key" ON "MockExamTemplateSection"("templateId", "subject");

-- CreateIndex
CREATE INDEX "MockExamSession_classroomId_examDate_idx" ON "MockExamSession"("classroomId", "examDate");

-- CreateIndex
CREATE INDEX "MockExamResult_enrollmentId_idx" ON "MockExamResult"("enrollmentId");

-- CreateIndex
CREATE UNIQUE INDEX "MockExamResult_sessionId_enrollmentId_sectionId_key" ON "MockExamResult"("sessionId", "enrollmentId", "sectionId");

-- AddForeignKey
ALTER TABLE "MockExamTemplate" ADD CONSTRAINT "MockExamTemplate_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MockExamTemplateSection" ADD CONSTRAINT "MockExamTemplateSection_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES "MockExamTemplate"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MockExamSession" ADD CONSTRAINT "MockExamSession_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES "MockExamTemplate"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MockExamSession" ADD CONSTRAINT "MockExamSession_classroomId_fkey" FOREIGN KEY ("classroomId") REFERENCES "Classroom"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MockExamSession" ADD CONSTRAINT "MockExamSession_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MockExamResult" ADD CONSTRAINT "MockExamResult_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "MockExamSession"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MockExamResult" ADD CONSTRAINT "MockExamResult_enrollmentId_fkey" FOREIGN KEY ("enrollmentId") REFERENCES "Enrollment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MockExamResult" ADD CONSTRAINT "MockExamResult_sectionId_fkey" FOREIGN KEY ("sectionId") REFERENCES "MockExamTemplateSection"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MockExamResult" ADD CONSTRAINT "MockExamResult_enteredById_fkey" FOREIGN KEY ("enteredById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

