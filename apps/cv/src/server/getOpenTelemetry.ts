import { opentelemetry } from '@elysiajs/opentelemetry';
import { DiagConsoleLogger, DiagLogLevel, diag } from '@opentelemetry/api';
import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-http';
import { BatchSpanProcessor } from '@opentelemetry/sdk-trace-node';
import { Elysia } from 'elysia';

import { env } from '../helpers/env';

export const getOpenTelemetry = () => {
  const url = env.OPEN_TELEMETRY_URL;
  const username = env.OPEN_TELEMETRY_USERNAME;
  const password = env.OPEN_TELEMETRY_PASSWORD;

  if (!url || !username || !password) {
    return new Elysia({ name: 'opentelemetry-disabled' });
  }

  diag.setLogger(new DiagConsoleLogger(), DiagLogLevel.INFO);

  const basicAuth = Buffer.from(`${username}:${password}`).toString('base64');
  return opentelemetry({
    spanProcessors: [
      new BatchSpanProcessor(
        new OTLPTraceExporter({
          url,
          headers: {
            Authorization: `Basic ${basicAuth}`,
          },
        }),
      ),
    ],
  });
};
