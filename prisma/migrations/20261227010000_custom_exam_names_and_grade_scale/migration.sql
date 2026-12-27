-- Exam names become free text instead of a fixed enum.
ALTER TABLE "ExamConfig" ALTER COLUMN "examType" TYPE TEXT USING "examType"::text;
DROP TYPE "ExamType";

-- Persist the institution's configurable letter-grade intervals; null falls back to the preset template.
ALTER TABLE "InstitutionPreset" ADD COLUMN "letterGrades" JSONB;
