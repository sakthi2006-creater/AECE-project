import type { NextFunction, Request, Response } from "express";
import { AppError } from "./errorHandler.js";

interface Bucket {
  timestamps: number[];
}

export interface RateLimitOptions {
  windowMs: number;
  maxRequests: number;
  keyPrefix?: string;
}

const buckets = new Map<string, Bucket>();

export function clearRateLimitBuckets(): void {
  buckets.clear();
}

export function createRateLimiter(options: RateLimitOptions) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const now = Date.now();
    const ip = req.ip || req.socket.remoteAddress || "unknown";
    const key = `${options.keyPrefix ?? "rl"}:${ip}`;
    const cutoff = now - options.windowMs;

    const existing = buckets.get(key);
    const active = existing ? existing.timestamps.filter((t) => t > cutoff) : [];

    if (active.length >= options.maxRequests) {
      const oldest = active[0] ?? now;
      const retryAfterSec = Math.max(1, Math.ceil((oldest + options.windowMs - now) / 1000));
      res.setHeader("Retry-After", String(retryAfterSec));
      next(
        new AppError(
          429,
          "RATE_LIMITED",
          "Too many authentication attempts. Please wait briefly and try again.",
          { retryAfterSeconds: retryAfterSec },
        ),
      );
      return;
    }

    active.push(now);
    buckets.set(key, { timestamps: active });
    next();
  };
}
