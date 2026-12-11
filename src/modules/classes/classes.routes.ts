import { Router } from "express";
import { asyncHandler } from "../../lib/asyncHandler";
import { authenticate, authorize } from "../../middleware/auth";
import * as controller from "./classes.controller";

const router = Router();

router.use(authenticate);

router.get("/", asyncHandler(controller.listClassesHandler));
router.post("/", authorize("MANAGER"), asyncHandler(controller.createClassHandler));
router.get("/:classId", asyncHandler(controller.getClassHandler));
router.post(
  "/:classId/enrollments",
  authorize("MANAGER"),
  asyncHandler(controller.enrollStudentHandler)
);
router.get("/:classId/courses", asyncHandler(controller.listCoursesHandler));
router.post(
  "/:classId/courses",
  authorize("MANAGER"),
  asyncHandler(controller.createCourseHandler)
);
router.post(
  "/:classId/teachers",
  authorize("MANAGER"),
  asyncHandler(controller.assignTeacherHandler)
);

export default router;
