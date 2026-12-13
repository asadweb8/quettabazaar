import { Request, Response, NextFunction } from 'express';
import { AppError } from './errorHandler.js';

interface RateLimitRecord {
  count: number;
  resetTime: number;
}

export function createRateLimiter(options: {
  windowMs: number;
  maxRequests: number;
  keyGenerator?: (req: Request) => string;
  message?: string;
  onLimitReached?: (req: Request, key: string) => void | Promise<void>;
}) {
  const store = new Map<string, RateLimitRecord>();

  return (req: Request, res: Response, next: NextFunction) => {
    const key = options.keyGenerator?.(req) || req.ip || req.socket.remoteAddress || 'unknown';
    const now = Date.now();

    // Periodically purge expired records to prevent unbounded memory growth
    if (store.size > 1000) {
      for (const [k, v] of store.entries()) {
        if (now > v.resetTime) store.delete(k);
      }
    }

    const record = store.get(key);

    if (!record || now > record.resetTime) {
      store.set(key, { count: 1, resetTime: now + options.windowMs });
      res.setHeader('X-RateLimit-Limit', String(options.maxRequests));
      res.setHeader('X-RateLimit-Remaining', String(Math.max(0, options.maxRequests - 1)));
      return next();
    }

    if (record.count >= options.maxRequests) {
      const retryAfterSec = Math.max(1, Math.ceil((record.resetTime - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      res.setHeader('X-RateLimit-Limit', String(options.maxRequests));
      res.setHeader('X-RateLimit-Remaining', '0');
      const err = new AppError(
        options.message || 'Too many requests, please try again later.',
        429,
        'TOO_MANY_REQUESTS'
      );
      if (options.onLimitReached) {
        return Promise.resolve(options.onLimitReached(req, key))
          .catch(() => {})
          .finally(() => next(err));
      }
      return next(err);
    }

    record.count++;
    res.setHeader('X-RateLimit-Limit', String(options.maxRequests));
    res.setHeader('X-RateLimit-Remaining', String(Math.max(0, options.maxRequests - record.count)));
    next();
  };
}
