import { mkdir, rename, rm } from 'node:fs/promises';
import { dirname, resolve as pathResolve } from 'node:path';
import { LangEnum, type LangType } from '@cv/helpers/date';
import { env } from '@cv/helpers/env';
import { logError } from '@cv/helpers/log';
import { recordSpan } from '@cv/helpers/telemetry';
import { Elysia, t } from 'elysia';

const outputPathByLang = Object.freeze({
  de: 'pdf/cv_pdf_de.pdf',
  en: 'pdf/cv_pdf_en.pdf',
});

const PDF_MAGIC = '%PDF-';
const GENERATE_TIMEOUT_MS = 60_000;
const GENERATE_ATTEMPTS = 2;

// Deduplicate concurrent generations per locale so parallel requests never
// race on the same output file.
const inFlight = new Map<LangType, Promise<string>>();

const isValidPdf = async (path: string): Promise<boolean> => {
  const file = Bun.file(path);
  if (!(await file.exists()) || file.size < PDF_MAGIC.length) {
    return false;
  }
  return (await file.slice(0, PDF_MAGIC.length).text()) === PDF_MAGIC;
};

const requestPdf = async (locale: LangType): Promise<Uint8Array> => {
  const response = await fetch(new URL('/', env.PUPPETEER_API_URL), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      url: `${env.SITE_URL}/${locale}`,
      format: 'a4',
      landscape: false,
      scale: 0.8,
      printBackground: true,
      omitBackground: true,
      margin: { top: 0, right: 0, bottom: 0, left: 0 },
    }),
    signal: AbortSignal.timeout(GENERATE_TIMEOUT_MS),
  });

  if (!response.ok) {
    const detail = await response.text().catch(() => '');
    throw new Error(`Failed to generate PDF: ${response.status} ${response.statusText} ${detail}`.trim());
  }

  const bytes = new Uint8Array(await response.arrayBuffer());
  if (new TextDecoder().decode(bytes.subarray(0, PDF_MAGIC.length)) !== PDF_MAGIC) {
    throw new Error(`Puppeteer returned a non-PDF response (${response.headers.get('content-type') ?? 'unknown'})`);
  }
  return bytes;
};

const generatePdf = async (locale: LangType, outputPath: string): Promise<string> => {
  await mkdir(dirname(outputPath), { recursive: true });
  const tmpPath = `${outputPath}.${process.pid}.${Date.now()}.tmp`;

  let lastError: unknown;
  for (let attempt = 1; attempt <= GENERATE_ATTEMPTS; attempt++) {
    try {
      const bytes = await recordSpan('Pdf.puppeteer', () => requestPdf(locale));
      await Bun.write(tmpPath, bytes);
      // Atomic replace: readers never see a partially written file.
      await rename(tmpPath, outputPath);
      return outputPath;
    } catch (error) {
      lastError = error;
      await rm(tmpPath, { force: true });
      logError('pdf_generation_attempt_failed', { error, locale, attempt });
    }
  }
  throw lastError;
};

const getFile = async (locale: LangType, isProduction = env.NODE_ENV === 'production'): Promise<string> => {
  const outputPath = pathResolve(process.cwd(), outputPathByLang[locale]);

  if (isProduction && (await isValidPdf(outputPath))) {
    return outputPath;
  }

  const pending = inFlight.get(locale);
  if (pending) {
    return pending;
  }

  const promise = generatePdf(locale, outputPath).finally(() => inFlight.delete(locale));
  inFlight.set(locale, promise);
  return promise;
};

export const pdfRoute = new Elysia().get(
  '/pdf',
  async ({ query }) => {
    const { locale } = query;
    try {
      const path = await getFile(locale);
      return new Response(Bun.file(path), {
        status: 200,
        headers: {
          'Content-Type': 'application/pdf',
          'Content-Disposition':
            env.NODE_ENV === 'production' ? `attachment; filename="philip_lehmann_cv_${locale}.pdf"` : 'inline',
          'Cache-Control': 'no-store',
        },
      });
    } catch (error) {
      logError('pdf_generation_failed', { error, locale });
      return new Response('The PDF could not be generated right now. Please try again in a moment.', {
        status: 503,
        headers: {
          'Content-Type': 'text/plain; charset=utf-8',
          'Retry-After': '10',
          'Cache-Control': 'no-store',
        },
      });
    }
  },
  {
    query: t.Object({
      locale: t.Enum(LangEnum),
    }),
  },
);
