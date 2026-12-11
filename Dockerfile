# syntax=docker/dockerfile:1

# ---- Build: install, run the unit tests, build the client ----
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm test && npm run build

# ---- Run: production dependencies, the server source, the experiments and the built client ----
FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production \
    PORT=8091 \
    LAB_DATA_DIR=/data
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund && npm cache clean --force
COPY --from=build /app/src ./src
COPY --from=build /app/experiments ./experiments
COPY --from=build /app/dist ./dist
# Tests are not needed at run time; /data belongs to the unprivileged node user.
RUN find src experiments -name '*.test.ts' -delete && rm -rf src/server/fixtures \
 && mkdir -p /data && chown node:node /data
USER node
VOLUME /data
EXPOSE 8091
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -q -O /dev/null "http://127.0.0.1:${PORT}/healthz" || exit 1
CMD ["node", "--experimental-strip-types", "--disable-warning=ExperimentalWarning", "src/server/main.ts"]
