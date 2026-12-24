# SQLite, photos and results live in /data. Mount a volume there to keep visitors'
# data across restarts; without one, the app restarts with just the sample try-ons.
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
RUN mkdir -p /data/storage && cd apps/web && bun run build \
    && rm -f /data/nyx.db* && sh start.sh setup

# Serve with Node: "next start" under Bun needs about six times the CPU to boot,
# which is minutes on a small free host. Bun is only here for start.sh's setup.
FROM node:26-slim
WORKDIR /app
COPY --from=app /usr/local/bin/bun /usr/local/bin/bun
RUN ln -s bun /usr/local/bin/bunx
COPY --from=app /app /app
COPY --from=app /data /data
ENV NODE_ENV=production \
    DATABASE_URL=file:/data/nyx.db \
    STORAGE_DIR=/data/storage \
    PORT=3000
EXPOSE 3000
CMD ["sh", "apps/web/start.sh"]
