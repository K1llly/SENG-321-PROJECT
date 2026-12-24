import { Router } from "express";
import { asyncHandler } from "../../lib/asyncHandler";
import { authenticate, authorize } from "../../middleware/auth";
import * as controller from "./scheduling.controller";

const router = Router();

router.use("/schedule", authenticate);
router.use("/teachers", authenticate);

router.get("/schedule", asyncHandler(controller.getScheduleHandler));
router.post("/schedule/auto-fill", authorize("MANAGER"), asyncHandler(controller.autoFillHandler));
router.post("/schedule/publish", authorize("MANAGER"), asyncHandler(controller.publishScheduleHandler));
router.post("/schedule/slots", authorize("MANAGER"), asyncHandler(controller.createScheduleSlotHandler));
router.patch(
  "/schedule/slots/:slotId/pin",
  authorize("MANAGER"),
  asyncHandler(controller.pinScheduleSlotHandler)
);
router.delete(
  "/schedule/slots/:slotId",
  authorize("MANAGER"),
  asyncHandler(controller.deleteScheduleSlotHandler)
);

router.get(
  "/teachers/me/availability",
  authorize("TEACHER"),
  asyncHandler(controller.getMyAvailabilityHandler)
);
router.put(
  "/teachers/me/availability",
  authorize("TEACHER"),
  asyncHandler(controller.setMyAvailabilityHandler)
);
router.get(
  "/teachers/:teacherId/availability",
  authorize("MANAGER", "TEACHER"),
  asyncHandler(controller.getTeacherAvailabilityHandler)
);
router.put(
  "/teachers/:teacherId/availability",
  authorize("MANAGER"),
  asyncHandler(controller.setTeacherAvailabilityHandler)
);

export default router;
