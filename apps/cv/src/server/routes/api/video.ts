import { env } from '@cv/helpers/env';
import { recordSpan } from '@cv/helpers/telemetry';
import { S3Client } from 'bun';
import { Elysia, t } from 'elysia';

// Only the video renditions and poster images the frontend requests (see components/video.tsx).
const VIDEO_NAME_PATTERN = String.raw`^[A-Za-z0-9_-]+\.(av1\.mp4|mp4|m4v|webm|webp)$`;

let client: S3Client | null = null;

const getS3Client = () => {
  client ??= new S3Client({
    endpoint: `https://${env.MINIO_ENDPOINT}`,
    accessKeyId: env.MINIO_ACCESS_KEY,
    secretAccessKey: env.MINIO_SECRET_KEY,
    bucket: env.MINIO_BUCKET_NAME,
    region: env.MINIO_REGION,
  });
  return client;
};

export const videoRoute = new Elysia({ prefix: '/video' }).get(
  '/:name',
  ({ params, redirect }) => {
    const { name } = params;

    return recordSpan('S3Client.presign', () => {
      const url = getS3Client().presign(`videos/${name}`, { expiresIn: 3600 });
      return redirect(url, 307);
    });
  },
  { params: t.Object({ name: t.String({ pattern: VIDEO_NAME_PATTERN, maxLength: 128 }) }) },
);
