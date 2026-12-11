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

const STATUS_TITLES: Record<number, string> = {
  400: "Bad Request",
  401: "Unauthorized",
  403: "Forbidden",
  404: "Not Found",
  409: "Conflict",
  422: "Unprocessable Entity"
};

function titleForStatus(status: number): string {
  return STATUS_TITLES[status] ?? "Error";
}

function sendProblem(res: Response, status: number, code: string, detail?: string): void {
  res.set("Content-Type", "application/problem+json");
  const body: Record<string, unknown> = { title: titleForStatus(status), status, code };
  if (detail) {
    body.detail = detail;
  }
  res.status(status).json(body);
}

function isMalformedJson(error: unknown): boolean {
  const candidate = error as { status?: number; type?: string };
  return candidate?.status === 400 && candidate?.type === "entity.parse.failed";
}

export function notFoundHandler(_req: Request, res: Response): void {
  sendProblem(res, 404, "NOT_FOUND");
}

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  if (err instanceof HttpError) {
    sendProblem(res, err.status, err.code, err.message);
    return;
  }

  if (isMalformedJson(err)) {
    sendProblem(res, 400, "INVALID_JSON", "Malformed JSON request body");
    return;
  }

  sendProblem(res, 500, "INTERNAL_ERROR");
}
