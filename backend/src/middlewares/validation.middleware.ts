import { RequestHandler } from 'express';
import { AnyZodObject, ZodError } from 'zod';
import { AppError } from '@/helpers/error.helper';

interface ParsedRequest {
  body?: unknown;
  query?: unknown;
  params?: unknown;
}

const forwardValidationError = (error: unknown, next: Parameters<RequestHandler>[2]): void => {
  if (error instanceof ZodError) {
    next(
      AppError.validationFailed(
        error.errors.map((issue) => ({
          field: issue.path.join('.'),
          message: issue.message,
        }))
      )
    );
    return;
  }
  next(error);
};

export const validate =
  (schema: AnyZodObject): RequestHandler =>
  (req, _res, next): void => {
    void schema
      .parseAsync({ body: req.body as unknown, query: req.query, params: req.params })
      .then((value: unknown) => {
        const parsed = value as ParsedRequest;
        if (parsed.body !== undefined) req.body = parsed.body;
        if (parsed.query !== undefined) req.query = parsed.query as typeof req.query;
        if (parsed.params !== undefined) req.params = parsed.params as typeof req.params;
        next();
      })
      .catch((error: unknown) => forwardValidationError(error, next));
  };
