import { Router } from "express";
import { asyncHandler } from "../../lib/asyncHandler";
import { authenticate, authorize } from "../../middleware/auth";
import * as controller from "./council.controller";

const router = Router();

router.use("/council-cases", authenticate, authorize("MANAGER"));
router.get("/council-cases", asyncHandler(controller.listCouncilCasesHandler));
router.post("/council-cases", asyncHandler(controller.createCouncilCaseHandler));
router.patch("/council-cases/:caseId", asyncHandler(controller.resolveCouncilCaseHandler));

export default router;
