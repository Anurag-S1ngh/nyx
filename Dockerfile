# Nyx needs a persistent disk for SQLite, photos and results: mount a volume at /data.
FROM oven/bun:1.4 AS app
WORKDIR /app
COPY . .
RUN bun install --frozen-lockfile
# The build validates these; live keys and modes are set at runtime by the host.
ENV NODE_ENV=production \
    DATABASE_URL=file:/data/nyx.db \
    STORAGE_DIR=/data/storage \
    PORT=3000
# The build imports the server code, which opens the database: give it a place to.
RUN mkdir -p /data/storage && cd apps/web && bun run build
EXPOSE 3000
VOLUME /data
CMD ["sh", "apps/web/start.sh"]
