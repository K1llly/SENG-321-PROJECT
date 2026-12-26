import cors from "cors";
import express, { type Express } from "express";
import { env } from "./config/env";
import { authRouter, usersRouter } from "./modules/auth/auth.routes";
import classesRouter from "./modules/classes/classes.routes";
import {
  coursesRouter,
  gradingRouter,
  studentsRouter
} from "./modules/grading/grading.routes";
import attendanceRouter from "./modules/attendance/attendance.routes";
import councilRouter from "./modules/council/council.routes";
import schedulingRouter from "./modules/scheduling/scheduling.routes";
import { errorHandler, notFoundHandler } from "./middleware/error";
import setupRouter from "./modules/setup/setup.routes";
import mockExamsRouter, { studentMockExamRouter } from "./modules/mock-exams/mock-exams.routes";
import swaggerUi from "swagger-ui-express";
import { getOpenApiDocument } from "./docs/openapi";

export function createApp(): Express {
  const app = express();

  app.use(cors({ origin: env.corsOrigins }));
  app.use(express.json());

  app.get("/health", (_req, res) => {
    res.status(200).json({ status: "ok" });
  });

  // Interactive API documentation (Swagger UI) for the OpenAPI 3.1 contract.
  // The contract file may be absent from the serverless bundle, so the docs are
  // optional and must never break the API itself.
  try {
    app.get("/api-docs/openapi.yaml", (_req, res) => {
      res.type("application/yaml").sendFile("api/seng321-project.yaml", { root: process.cwd() });
    });
    app.use(
      "/api-docs",
      swaggerUi.serve,
      swaggerUi.setup(getOpenApiDocument(), {
        customSiteTitle: "Education Management System API",
        swaggerOptions: { persistAuthorization: true }
      })
    );
  } catch (error) {
    console.warn("Swagger UI disabled:", error);
  }

  app.use("/setup", setupRouter);

  app.use("/auth", authRouter);
  app.use("/users", usersRouter);
  app.use("/classes", classesRouter);
  app.use("/grading", gradingRouter);
  app.use("/courses", coursesRouter);
  app.use("/students", studentsRouter);
  app.use(attendanceRouter);
  app.use(councilRouter);
  app.use(schedulingRouter);
  app.use("/mock-exams", mockExamsRouter);
  app.use("/students", studentMockExamRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

// Vercel detects `src/app` as the Express entry point and requires a default
// export of the app instance; the named factory stays for the tests and server.
export default createApp();
