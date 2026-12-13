import { buildAssets, manifestPath, writeManifest } from '../server/assets';

const assets = await buildAssets();
await writeManifest(assets);
console.log(`Built ${assets.length} assets, manifest written to ${manifestPath}`);
