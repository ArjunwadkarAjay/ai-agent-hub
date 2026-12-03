import type { NextFunction, Request, Response } from "express";
import { z } from "zod";
import { HttpError } from "../store.js";

export const ah =
  (fn: (req: Request, res: Response, next: NextFunction) => unknown) => (req: Request, res: Response, next: NextFunction) =>
    Promise.resolve(fn(req, res, next)).catch(next);

export function parse<S extends z.ZodType>(schema: S, value: unknown): z.infer<S> {
  const r = schema.safeParse(value);
  if (!r.success) throw new HttpError(400, z.prettifyError(r.error), "invalid_request");
  return r.data;
}

export const param = (req: Request, name: string): string => String(req.params[name]);
