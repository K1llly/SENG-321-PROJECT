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
import openApiDocument from "./docs/openapi-spec.json";

const SWAGGER_UI_HTML = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Education Management System API</title>
  <link rel="stylesheet" href="https://unpkg.com/swagger-ui-dist@5.36.0/swagger-ui.css" />
</head>
<body>
  <div id="swagger-ui"></div>
  <script src="https://unpkg.com/swagger-ui-dist@5.36.0/swagger-ui-bundle.js" crossorigin></script>
  <script>
    window.onload = function () {
      window.ui = SwaggerUIBundle({
        url: "/api-docs/openapi.json",
        dom_id: "#swagger-ui",
        presets: [SwaggerUIBundle.presets.apis],
        persistAuthorization: true
      });
    };
  </script>
</body>
</html>`;

export function createApp(): Express {
  const app = express();

  app.use(cors({ origin: env.corsOrigins }));
  app.use(express.json());

  app.get("/health", (_req, res) => {
    res.status(200).json({ status: "ok" });
  });

  // Interactive API documentation for the OpenAPI 3.1 contract.
  // The assets come from the public swagger-ui-dist CDN instead of the local
  // node_modules copy: serverless bundles do not ship the static files, which
  // left the page blank in production. The YAML is served from the contract file.
  // The JSON spec is imported from source so it is always present in the
  // serverless bundle (the YAML file is not traced into the function).
  app.get("/api-docs/openapi.json", (_req, res) => {
    res.json(openApiDocument);
  });
  app.get("/api-docs/openapi.yaml", (_req, res) => {
    res.type("application/yaml").sendFile("api/seng321-project.yaml", { root: process.cwd() }, (error) => {
      if (error && !res.headersSent) {
        res.status(404).end();
      }
    });
  });
  app.get("/api-docs", (_req, res) => {
    res.type("html").send(SWAGGER_UI_HTML);
  });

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
