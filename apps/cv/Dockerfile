# Build stage: compile the browser bundle once, at image build time.
FROM oven/bun:1.4.5 AS builder
WORKDIR /app

ENV NODE_ENV=production

COPY package.json bun.lock tsconfig.json ./
RUN bun install --frozen-lockfile

COPY apps/cv/tsconfig.json ./apps/cv/tsconfig.json
COPY apps/cv/src ./apps/cv/src
RUN bun apps/cv/src/scripts/build-assets.ts

# Production stage
FROM oven/bun:1.4.5 AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV PORT=3000

COPY package.json bun.lock tsconfig.json ./
RUN bun install --frozen-lockfile --production

COPY apps/cv/tsconfig.json ./apps/cv/tsconfig.json
COPY apps/cv/public ./apps/cv/public
COPY apps/cv/src ./apps/cv/src
COPY --from=builder /app/dist/apps/cv/assets ./dist/apps/cv/assets

# Application files stay root-owned and read-only for the runtime user;
# only the PDF cache directory is writable.
RUN mkdir -p /app/pdf && chown 1000:1000 /app/pdf

USER 1000

EXPOSE $PORT

CMD ["bun", "--production", "apps/cv/src/index.ts"]
