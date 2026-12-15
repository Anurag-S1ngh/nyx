# Nyx needs a persistent disk for SQLite, photos and results: mount a volume at /data.
FROM oven/bun:1.4 AS app
WORKDIR /app
COPY . .
RUN bun install --frozen-lockfile
ENV NODE_ENV=production
RUN cd apps/web && bun run build
ENV DATABASE_URL=file:/data/nyx.db \
    STORAGE_DIR=/data/storage \
    PORT=3000
EXPOSE 3000
VOLUME /data
CMD ["sh", "apps/web/start.sh"]
