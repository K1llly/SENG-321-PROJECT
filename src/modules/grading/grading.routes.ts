import { Router } from "express";
import { asyncHandler } from "../../lib/asyncHandler";
import { authenticate, authorize } from "../../middleware/auth";
import * as controller from "./grading.controller";

export const gradingRouter = Router();
gradingRouter.use(authenticate);
gradingRouter.get("/grade-scale", asyncHandler(controller.getGradeScaleHandler));
gradingRouter.put(
  "/grade-scale",
  authorize("TEACHER", "MANAGER"),
  asyncHandler(controller.updateGradeScaleHandler)
);

export const coursesRouter = Router();
coursesRouter.use(authenticate);
coursesRouter.get("/:courseId/exam-config", asyncHandler(controller.getExamConfigHandler));
coursesRouter.put(
  "/:courseId/exam-config",
  authorize("TEACHER", "MANAGER"),
  asyncHandler(controller.updateExamConfigHandler)
);

export const studentsRouter = Router();
studentsRouter.use(authenticate);
studentsRouter.post(
  "/:studentId/grades",
  authorize("TEACHER", "MANAGER"),
  asyncHandler(controller.addGradeHandler)
);
studentsRouter.get("/:studentId/report-card", asyncHandler(controller.getReportCardHandler));
