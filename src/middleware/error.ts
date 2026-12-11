import type { NextFunction, Request, Response } from "express";

export class HttpError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly code = "ERROR"
  ) {
    super(message);
    this.name = "HttpError";
  }
}

export function notFoundHandler(_req: Request, res: Response): void {
  res.status(404).json({ title: "Not Found", status: 404, code: "NOT_FOUND" });
}

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  if (err instanceof HttpError) {
    res.status(err.status).json({
      title: err.name,
      status: err.status,
      code: err.code,
      detail: err.message
    });
    return;
  }

  const detail = err instanceof Error ? err.message : "Unexpected error";
  res.status(500).json({
    title: "Internal Server Error",
    status: 500,
    code: "INTERNAL_ERROR",
    detail
  });
}
