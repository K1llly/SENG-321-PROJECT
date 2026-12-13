import cors from "cors";
import express, { type Express } from "express";
import { authRouter, usersRouter } from "./modules/auth/auth.routes";
import classesRouter from "./modules/classes/classes.routes";
import { coursesRouter, studentsRouter } from "./modules/grading/grading.routes";
import attendanceRouter from "./modules/attendance/attendance.routes";
import { errorHandler, notFoundHandler } from "./middleware/error";
import setupRouter from "./modules/setup/setup.routes";

export function createApp(): Express {
  const app = express();

  app.use(cors());
  app.use(express.json());

  app.get("/health", (_req, res) => {
    res.status(200).json({ status: "ok" });
  });
  app.use("/setup", setupRouter);

  app.use("/auth", authRouter);
  app.use("/users", usersRouter);
  app.use("/classes", classesRouter);
  app.use("/courses", coursesRouter);
  app.use("/students", studentsRouter);
  app.use(attendanceRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
