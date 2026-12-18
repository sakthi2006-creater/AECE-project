import type { NextFunction, Request, Response } from "express";
import { type ZodType } from "@workspace/api-zod";
import { AppError } from "./errorHandler.js";

interface ValidationSchemas {
  body?: ZodType;
  query?: ZodType;
  params?: ZodType;
}

export function validateRequest(schemas: ValidationSchemas) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (schemas.params) {
      const parsed = schemas.params.safeParse(req.params);
      if (!parsed.success) {
        next(
          new AppError(400, "VALIDATION_ERROR", "Invalid route parameters.", {
            issues: parsed.error.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
          }),
        );
        return;
      }
      req.params = parsed.data as Record<string, string>;
    }

    if (schemas.query) {
      const parsed = schemas.query.safeParse(req.query);
      if (!parsed.success) {
        next(
          new AppError(400, "VALIDATION_ERROR", "Invalid query parameters.", {
            issues: parsed.error.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
          }),
        );
        return;
      }
      Object.defineProperty(req, "query", {
        value: parsed.data,
        writable: true,
        configurable: true,
        enumerable: true,
      });
    }

    if (schemas.body) {
      const parsed = schemas.body.safeParse(req.body);
      if (!parsed.success) {
        next(
          new AppError(400, "VALIDATION_ERROR", "Invalid request body.", {
            issues: parsed.error.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
          }),
        );
        return;
      }
      req.body = parsed.data;
    }

    next();
  };
}
