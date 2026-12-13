import { env } from '@cv/helpers/env';
import { logError } from '@cv/helpers/log';

export const assetsPath = 'dist/apps/cv/assets';
export const manifestPath = `${assetsPath}/manifest.json`;
const assetEntry = 'apps/cv/src/frontend/pages/cv/main.tsx';

export type AssetEntry = {
  /** URL path below /static, e.g. "/main-abc123.js" */
  urlPath: string;
  /** File path relative to the working directory */
  filePath: string;
  type: string;
  kind: Bun.BuildArtifact['kind'];
};

const toUrlPath = (absolutePath: string) => {
  const outdirIndex = absolutePath.indexOf(assetsPath);
  const relativePath = outdirIndex === -1 ? absolutePath : absolutePath.slice(outdirIndex + assetsPath.length);
  return `/${relativePath.replace(/^(\.\/|\/)+/, '')}`;
};

const toEntry = (artifact: Bun.BuildArtifact): AssetEntry => {
  const urlPath = toUrlPath(artifact.path);
  return { urlPath, filePath: `${assetsPath}${urlPath}`, type: artifact.type, kind: artifact.kind };
};

export const buildAssets = async (): Promise<AssetEntry[]> => {
  const isProduction = env.NODE_ENV === 'production';
  const result = await Bun.build({
    entrypoints: [assetEntry],
    target: 'browser',
    splitting: true,
    // Source maps are only emitted (and therefore served) in development.
    sourcemap: isProduction ? 'none' : 'linked',
    naming: {
      entry: '[dir]/[name]-[hash].[ext]',
      chunk: 'chunks/[name]-[hash].[ext]',
      asset: 'assets/[name]-[hash].[ext]',
    },
    minify: isProduction ? { identifiers: true, syntax: true, whitespace: true } : false,
    outdir: assetsPath,
  });

  if (!result.success) {
    logError('asset_build_failed', { entrypoints: [assetEntry] });
    for (const log of result.logs) {
      logError('asset_build_log', { log });
    }
    throw new Error(`Failed to build assets: ${assetEntry}`);
  }

  return result.outputs.flatMap((artifact) =>
    artifact.sourcemap ? [toEntry(artifact), toEntry(artifact.sourcemap)] : [toEntry(artifact)],
  );
};

export const writeManifest = async (assets: AssetEntry[]) => {
  await Bun.write(manifestPath, JSON.stringify(assets, null, 2));
};

/**
 * Production reads the manifest produced at image build time (`bun apps/cv/src/scripts/build-assets.ts`),
 * so the container never writes to its filesystem. Development builds on startup.
 */
export const loadAssets = async (): Promise<AssetEntry[]> => {
  if (env.NODE_ENV === 'production') {
    const manifest = Bun.file(manifestPath);
    if (!(await manifest.exists())) {
      throw new Error(
        `Asset manifest ${manifestPath} is missing. Run "bun apps/cv/src/scripts/build-assets.ts" first.`,
      );
    }
    return (await manifest.json()) as AssetEntry[];
  }
  return buildAssets();
};
