import type { NextFunction, Request, Response } from "express";
import { logger } from "../lib/logger.js";

export class AppError extends Error {
  readonly statusCode: number;
  readonly code: string;
  readonly details?: Record<string, unknown>;

  constructor(
    statusCode: number,
    code: string,
    message: string,
    details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = "AppError";
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

export function buildResponseMeta(req: Request) {
  return {
    requestId: req.requestId ?? "unknown",
    timestamp: new Date().toISOString(),
  };
}

export function sendSuccess<T>(req: Request, res: Response, data: T, statusCode = 200): void {
  res.status(statusCode).json({
    ok: true,
    data,
    meta: buildResponseMeta(req),
  });
}

export function notFoundHandler(req: Request, _res: Response, next: NextFunction): void {
  next(new AppError(404, "NOT_FOUND", `Route not found: ${req.method} ${req.path}`));
}

export function errorHandler(err: unknown, req: Request, res: Response, _next: NextFunction): void {
  const requestId = req.requestId ?? "unknown";

  if (err instanceof AppError) {
    logger.warn({ requestId, code: err.code, statusCode: err.statusCode }, err.message);
    res.status(err.statusCode).json({
      ok: false,
      error: {
        code: err.code,
        message: err.message,
        ...(err.details ? { details: err.details } : {}),
      },
      meta: buildResponseMeta(req),
    });
    return;
  }

  const bodyParserErr = err as { type?: string; status?: number };
  if (bodyParserErr?.type === "entity.parse.failed" || bodyParserErr?.status === 400) {
    res.status(400).json({
      ok: false,
      error: {
        code: "INVALID_JSON",
        message: "Malformed JSON request payload.",
      },
      meta: buildResponseMeta(req),
    });
    return;
  }

  if (bodyParserErr?.type === "entity.too.large" || bodyParserErr?.status === 413) {
    res.status(413).json({
      ok: false,
      error: {
        code: "PAYLOAD_TOO_LARGE",
        message: "Request payload exceeds configured size limit.",
      },
      meta: buildResponseMeta(req),
    });
    return;
  }

  logger.error({ requestId, err }, "Unhandled server error");
  res.status(500).json({
    ok: false,
    error: {
      code: "INTERNAL_ERROR",
      message: "An unexpected internal error occurred.",
    },
    meta: buildResponseMeta(req),
  });
}
