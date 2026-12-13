import { env } from '@cv/helpers/env';
import { logInfo } from '@cv/helpers/log';
import { staticPlugin } from '@elysiajs/static';
import { Elysia } from 'elysia';
import { type AssetEntry, loadAssets } from '../assets';

const publicPath = 'apps/cv/public';

const serveTextFile = (root: Elysia, urlPath: string, filePath: string) => {
  return root.get(urlPath, async () => {
    const file = Bun.file(filePath);
    if (!(await file.exists())) {
      return new Response('Not Found', { status: 404 });
    }
    return new Response(file, {
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
      },
    });
  });
};

const createStaticRoutes = (assets: AssetEntry[]) => {
  let route = new Elysia();
  route = serveTextFile(route, '/robots.txt', `${publicPath}/robots.txt`);
  route = serveTextFile(route, '/.well-known/security.txt', `${publicPath}/.well-known/security.txt`);

  let staticRoute = new Elysia({ prefix: '/static' }).use(staticPlugin({ prefix: '/', assets: publicPath }));

  for (const asset of assets) {
    logInfo('static_asset_registered', { path: asset.urlPath, type: asset.type, kind: asset.kind });
    staticRoute = staticRoute.get(asset.urlPath, () => {
      return new Response(Bun.file(asset.filePath), {
        headers: {
          'Content-Type': asset.type,
          'Cache-Control': env.NODE_ENV === 'production' ? 'public, max-age=31536000, immutable' : 'no-cache',
        },
      });
    });
  }

  route.use(staticRoute);
  return route;
};

export const assets = await loadAssets();
export const staticRoute = createStaticRoutes(assets);
