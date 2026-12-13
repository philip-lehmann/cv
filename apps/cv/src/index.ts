import { Elysia } from 'elysia';

import { env } from './helpers/env';
import { logError, logInfo } from './helpers/log';
import { getOpenTelemetry } from './server/getOpenTelemetry';
import { apiRoute } from './server/routes/api';
import { pageRoute } from './server/routes/page';
import { staticRoute } from './server/routes/static';
import { buildSecurityHeaders } from './server/securityHeaders';

const requestTimings = new WeakMap<Request, number>();
const securityHeaders = buildSecurityHeaders();

const publicErrorMessage = (status: number) => {
  if (status === 404) return 'Not Found';
  if (status < 500) return 'Bad Request';
  return 'Internal Server Error';
};

new Elysia()
  .use(getOpenTelemetry())
  .onRequest(({ request, set }) => {
    requestTimings.set(request, Date.now());
    Object.assign(set.headers, securityHeaders);
  })
  .onError(({ error, request, set }) => {
    const url = new URL(request.url);

    const status =
      typeof (error as { status?: unknown }).status === 'number' ? (error as { status: number }).status : 500;
    set.status = status;

    logError('http_error', {
      type: 'http',
      method: request.method,
      path: url.pathname,
      status,
      error,
    });

    // Never echo internal error messages back to the client.
    return publicErrorMessage(status);
  })
  .onAfterHandle(({ set, request, status }) => {
    const start = requestTimings.get(request);
    const durationMs = start ? Date.now() - start : undefined;
    const url = new URL(request.url);
    logInfo('http_request', {
      type: 'http',
      method: request.method,
      path: url.pathname,
      status: set.status ?? status,
      duration_ms: durationMs,
    });
    requestTimings.delete(request);
  })
  .use(staticRoute)
  .use(apiRoute)
  .use(pageRoute)
  .listen({ port: env.PORT, hostname: '0.0.0.0' }, (server) => {
    logInfo('server_listen', { host: server.hostname, port: server.port });
  });
