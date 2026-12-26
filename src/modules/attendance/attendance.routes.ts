import { Router } from "express";
import { asyncHandler } from "../../lib/asyncHandler";
import { authenticate, authorize } from "../../middleware/auth";
import * as controller from "./attendance.controller";

// US-03 attendance: mounted at the app root because it spans /classes and /students.
const router = Router();

router.post(
  "/classes/:classId/attendance",
  authenticate,
  authorize("TEACHER"),
  asyncHandler(controller.recordAttendanceHandler)
);
router.get(
  "/attendance/overview",
  authenticate,
  authorize("MANAGER"),
  asyncHandler(controller.getAttendanceOverviewHandler)
);
router.get(
  "/students/:studentId/attendance",
  authenticate,
  asyncHandler(controller.getStudentAttendanceHandler)
);

export default router;
