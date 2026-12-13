import { isLocale, type LangType } from '@cv/helpers/date';
import { Elysia } from 'elysia';
import { serveApp } from '../App';

const DEFAULT_LOCALE: LangType = 'en';

/**
 * Picks the best supported locale from an Accept-Language header,
 * e.g. "fr-CH, de;q=0.9, en;q=0.8" -> "de".
 */
export const negotiateLocale = (acceptLanguage: string | undefined): LangType => {
  if (!acceptLanguage) return DEFAULT_LOCALE;

  const candidates = acceptLanguage
    .split(',')
    .map((part, index) => {
      const [tag = '', ...params] = part.trim().split(';');
      const qParam = params.find((param) => param.trim().startsWith('q='));
      const q = qParam ? Number(qParam.trim().slice(2)) : 1;
      return { language: tag.trim().split('-')[0]?.toLowerCase() ?? '', q: Number.isNaN(q) ? 0 : q, index };
    })
    .filter(({ q }) => q > 0)
    .sort((a, b) => b.q - a.q || a.index - b.index);

  for (const { language } of candidates) {
    if (isLocale(language)) return language;
  }
  return DEFAULT_LOCALE;
};

export const pageRoute = new Elysia()
  .get('/', ({ headers, redirect }) => {
    return redirect(`/${negotiateLocale(headers['accept-language'])}`);
  })
  .get('/de', ({ path, query }) => {
    return serveApp('cv', { locale: 'de' }, { pathname: path, search: new URLSearchParams(query).toString() });
  })
  .get('/en', ({ path, query }) => {
    return serveApp('cv', { locale: 'en' }, { pathname: path, search: new URLSearchParams(query).toString() });
  });
