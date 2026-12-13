-- SCRUM-26 / US-03: an absence can be recorded as excused (Present / Absent / Late / Excused).
ALTER TYPE "AttendanceStatus" ADD VALUE IF NOT EXISTS 'EXCUSED';
