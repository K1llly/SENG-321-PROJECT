import { Router } from "express";
import { asyncHandler } from "../../lib/asyncHandler";
import { authenticate, authorize } from "../../middleware/auth";
import * as controller from "./mock-exams.controller";

// US-07 mock exams. Templates and sessions are managed by the manager, results are entered by
// the class's teacher, and students read their own results.
const router = Router();
router.use(authenticate);

router.get("/policy", asyncHandler(controller.getPolicyHandler));

router.get("/templates", authorize("MANAGER", "TEACHER"), asyncHandler(controller.listTemplatesHandler));
router.post("/templates", authorize("MANAGER"), asyncHandler(controller.createTemplateHandler));
router.get(
  "/templates/:templateId",
  authorize("MANAGER", "TEACHER"),
  asyncHandler(controller.getTemplateHandler)
);
router.put("/templates/:templateId", authorize("MANAGER"), asyncHandler(controller.updateTemplateHandler));
router.delete(
  "/templates/:templateId",
  authorize("MANAGER"),
  asyncHandler(controller.deleteTemplateHandler)
);

router.get("/sessions", asyncHandler(controller.listSessionsHandler));
router.post("/sessions", authorize("MANAGER"), asyncHandler(controller.createSessionHandler));
router.get("/sessions/:sessionId", asyncHandler(controller.getSessionHandler));
router.delete("/sessions/:sessionId", authorize("MANAGER"), asyncHandler(controller.deleteSessionHandler));
router.put(
  "/sessions/:sessionId/results",
  authorize("TEACHER"),
  asyncHandler(controller.saveResultsHandler)
);

export default router;

// Mounted at /students next to the report card and attendance endpoints.
export const studentMockExamRouter = Router();
studentMockExamRouter.get(
  "/:studentId/mock-exam-results",
  authenticate,
  asyncHandler(controller.getStudentResultsHandler)
);
