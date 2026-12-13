import { env } from '@cv/helpers/env';

const GOOGLE_ANALYTICS_HOSTS = [
  'https://www.googletagmanager.com',
  'https://*.google-analytics.com',
  'https://*.analytics.google.com',
];

const buildContentSecurityPolicy = () => {
  // Videos and posters are served from presigned MinIO URLs (see /api/video).
  const minioEndpoint = env.MINIO_ENDPOINT_OPTIONAL;
  const minio = minioEndpoint ? [`https://${minioEndpoint}`] : [];

  const directives: Record<string, string[]> = {
    'default-src': ["'self'"],
    'script-src': ["'self'", 'https://www.googletagmanager.com'],
    // Emotion (MUI) injects <style> tags at runtime.
    'style-src': ["'self'", "'unsafe-inline'"],
    'img-src': ["'self'", 'data:', ...GOOGLE_ANALYTICS_HOSTS, ...minio],
    'media-src': ["'self'", ...minio],
    'font-src': ["'self'"],
    'connect-src': ["'self'", ...GOOGLE_ANALYTICS_HOSTS],
    'object-src': ["'none'"],
    'base-uri': ["'self'"],
    'form-action': ["'self'"],
    'frame-ancestors': ["'none'"],
  };

  return Object.entries(directives)
    .map(([directive, sources]) => `${directive} ${sources.join(' ')}`)
    .join('; ');
};

export const buildSecurityHeaders = (): Record<string, string> => {
  const headers: Record<string, string> = {
    'Content-Security-Policy': buildContentSecurityPolicy(),
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Cross-Origin-Opener-Policy': 'same-origin',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
  };

  if (env.NODE_ENV === 'production') {
    // No includeSubDomains: the app also answers on the apex domain and other
    // *.philiplehmann.ch hosts are not necessarily HTTPS-only.
    headers['Strict-Transport-Security'] = 'max-age=31536000';
  }

  return headers;
};
