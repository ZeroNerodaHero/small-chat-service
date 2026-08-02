import { createHash, timingSafeEqual } from "crypto";
import type { NextFunction, Request, Response } from "express";
import { config } from "./config";

export function checkPassword(candidate: string): boolean {
  // Hash both sides so the buffers are always the same length.
  const a = createHash("sha256").update(candidate).digest();
  const b = createHash("sha256").update(config.adminPassword).digest();
  return timingSafeEqual(a, b);
}

export function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  const password = req.header("x-admin-password");
  if (typeof password !== "string" || !checkPassword(password)) {
    res.status(401).json({ error: "invalid admin password" });
    return;
  }
  next();
}
