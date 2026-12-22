import client from 'prom-client';
import type { Request, Response, NextFunction } from 'express';

const httpRequestDuration = new client.Histogram({
  name: 'indexmon_http_request_duration_seconds',
  help: 'HTTP request duration in seconds',
  labelNames: ['method', 'route', 'status'] as const,
  buckets: [0.01, 0.05, 0.1, 0.5, 1, 2, 5],
});

const httpRequestsTotal = new client.Counter({
  name: 'indexmon_http_requests_total',
  help: 'Total HTTP requests',
  labelNames: ['method', 'route', 'status'] as const,
});

// Express only sets req.route once a route handler runs, and this middleware is
// registered before the routes — so the route path must be read on finish.
const routeLabel = (req: Request): string => {
  const routePath = req.route?.path;
  if (typeof routePath === 'string' && routePath) {
    return (req.baseUrl || '') + routePath;
  }
  // Requests that matched no route (404s) would otherwise be unbounded.
  return 'unmatched';
};

export const httpMetricsMiddleware = (req: Request, res: Response, next: NextFunction) => {
  const end = httpRequestDuration.startTimer();
  res.on('finish', () => {
    const labels = { method: req.method, route: routeLabel(req), status: res.statusCode };
    httpRequestsTotal.inc(labels);
    end(labels);
  });
  next();
};
