import { z } from "zod";

export const classIdSchema = z.string().uuid();

export const createClassSchema = z.object({
  name: z.string().trim().min(1).max(120),
  capacity: z.number().int().min(1).max(100000),
  presetId: z.string().uuid().optional()
});

export const enrollStudentSchema = z.object({
  studentId: z.string().uuid()
});

export const createCourseSchema = z.object({
  name: z.string().trim().min(1).max(120),
  code: z.string().trim().min(1).max(40).optional()
});

export const assignTeacherSchema = z.object({
  courseId: z.string().uuid(),
  teacherId: z.string().uuid()
});

export type CreateClassInput = z.infer<typeof createClassSchema>;
export type CreateCourseInput = z.infer<typeof createCourseSchema>;
export type AssignTeacherInput = z.infer<typeof assignTeacherSchema>;
