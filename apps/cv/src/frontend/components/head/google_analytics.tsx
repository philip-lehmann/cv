import type { FC } from 'react';

type GoogleAnalyticsProps = {
  googleAnalyticsKey: string;
};

/**
 * Loads gtag.js. The `gtag('config', …)` bootstrap lives in the client bundle
 * (see initGoogleAnalytics) so the CSP doesn't need to allow inline scripts.
 */
export const GoogleAnalytics: FC<GoogleAnalyticsProps> = ({ googleAnalyticsKey }: GoogleAnalyticsProps) => {
  if (!googleAnalyticsKey) return null;
  return <script async src={`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(googleAnalyticsKey)}`} />;
};

declare global {
  interface Window {
    dataLayer?: unknown[];
  }
}

export const initGoogleAnalytics = (googleAnalyticsKey: string | undefined) => {
  if (!googleAnalyticsKey) return;
  window.dataLayer = window.dataLayer || [];
  const dataLayer = window.dataLayer;
  // gtag.js expects the `arguments` object itself to be pushed, not an array.
  function gtag(..._args: unknown[]) {
    // biome-ignore lint/complexity/noArguments: gtag.js requires the Arguments object
    dataLayer.push(arguments);
  }
  gtag('js', new Date());
  gtag('config', googleAnalyticsKey);
};
