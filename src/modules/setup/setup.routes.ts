import { Router } from "express";
import { asyncHandler } from "../../lib/asyncHandler";
import { authenticate, authorize } from "../../middleware/auth";
import * as controller from "./setup.controller";

// US-06 setup wizard. Every role can read the active preset (menus adapt to it);
// only the manager can run the wizard and change it.
const router = Router();
router.use(authenticate);

router.get("/presets", authorize("MANAGER"), controller.listPresetTemplatesHandler);
router.get("/preset", asyncHandler(controller.getPresetHandler));
router.put("/preset", authorize("MANAGER"), asyncHandler(controller.updatePresetHandler));

export default router;
