import { Router } from "express";
import { asyncHandler } from "../../lib/asyncHandler";
import { authenticate, authorize } from "../../middleware/auth";
import * as controller from "./auth.controller";

// US-01: POST /auth/login is public; everything else needs a valid JWT.
export const authRouter = Router();
authRouter.post("/login", asyncHandler(controller.loginHandler));
authRouter.get("/me", authenticate, asyncHandler(controller.meHandler));

// RBAC: only managers can list and create users (403 for other roles).
export const usersRouter = Router();
usersRouter.use(authenticate, authorize("MANAGER"));
usersRouter.get("/", asyncHandler(controller.listUsersHandler));
usersRouter.post("/", asyncHandler(controller.createUserHandler));
usersRouter.patch("/:userId/password", asyncHandler(controller.resetPasswordHandler));
usersRouter.patch("/:userId/status", asyncHandler(controller.updateUserStatusHandler));
usersRouter.delete("/:userId", asyncHandler(controller.deleteUserHandler));
