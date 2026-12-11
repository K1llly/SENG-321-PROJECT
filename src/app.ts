import cors from "cors";
import express, { type Express } from "express";
import classesRouter from "./modules/classes/classes.routes";
import { errorHandler, notFoundHandler } from "./middleware/error";

export function createApp(): Express {
  const app = express();

  app.use(cors());
  app.use(express.json());

  app.get("/health", (_req, res) => {
    res.status(200).json({ status: "ok" });
  });

  app.use("/classes", classesRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
