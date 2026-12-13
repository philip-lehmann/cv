import { env } from '@cv/helpers/env';
import { logError } from '@cv/helpers/log';
import { Elysia } from 'elysia';
import { consumeFaroRateLimit, validateFaroTempKey } from '../../faro';

const MAX_BODY_BYTES = 256 * 1024;
const ALLOWED_CONTENT_TYPES = ['application/json', 'text/plain'];

export const faroRoute = new Elysia({ prefix: '/faro' }).post('/collect', async ({ request, set }) => {
  const faroUrl = env.FARO_URL;
  const upstreamApiKey = env.FARO_API_KEY;

  if (!faroUrl || !upstreamApiKey) {
    set.status = 501;
    return { error: 'Faro collector is not configured.' };
  }

  const tempApiKey = request.headers.get('x-api-key');
  if (!tempApiKey || !(await validateFaroTempKey(tempApiKey))) {
    set.status = 401;
    return { error: 'Invalid Faro API key.' };
  }

  if (!(await consumeFaroRateLimit(tempApiKey))) {
    set.status = 429;
    set.headers['retry-after'] = '60';
    return { error: 'Too many requests.' };
  }

  const contentType = request.headers.get('content-type') ?? 'application/json';
  if (!ALLOWED_CONTENT_TYPES.some((allowed) => contentType.toLowerCase().startsWith(allowed))) {
    set.status = 415;
    return { error: 'Unsupported content type.' };
  }

  const declaredLength = Number(request.headers.get('content-length') ?? 0);
  if (declaredLength > MAX_BODY_BYTES) {
    set.status = 413;
    return { error: 'Payload too large.' };
  }

  const body = await request.text();
  if (Buffer.byteLength(body) > MAX_BODY_BYTES) {
    set.status = 413;
    return { error: 'Payload too large.' };
  }

  const headers: Record<string, string> = {
    'content-type': contentType,
    'x-api-key': upstreamApiKey,
  };

  const sessionId = request.headers.get('x-faro-session-id');
  if (sessionId) {
    headers['x-faro-session-id'] = sessionId;
  }

  try {
    const upstream = await fetch(faroUrl, {
      method: 'POST',
      headers,
      body,
      signal: AbortSignal.timeout(10_000),
    });

    const responseHeaders = new Headers();
    for (const name of ['content-type', 'x-faro-session-status', 'retry-after']) {
      const value = upstream.headers.get(name);
      if (value) {
        responseHeaders.set(name, value);
      }
    }

    return new Response(await upstream.text(), {
      status: upstream.status,
      headers: responseHeaders,
    });
  } catch (error: unknown) {
    logError('faro_proxy_failed', { error });
    set.status = 502;
    return { error: 'Failed to reach Faro collector.' };
  }
});
