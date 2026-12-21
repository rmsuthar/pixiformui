# Multi-stage production container for the PixiForm reference server.
# Build once:  docker build -t pixiform-server .
# Run:         docker run -p 8787:8787 -e SESSION_SECRET="$(openssl rand -base64 32)" -v pixiform-keys:/app/.keys pixiform-server

FROM node:22-alpine AS builder
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY tsconfig.json vite.config.ts index.html ./
COPY src ./src
COPY shared ./shared
RUN npm run build

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=8787

# Production runtime uses Node built-ins only (no node_modules needed).
COPY package.json ./
COPY --from=builder /app/dist ./dist
COPY server ./server
COPY shared ./shared

RUN mkdir -p /app/.keys && chown -R node:node /app/.keys
USER node

EXPOSE 8787
HEALTHCHECK --interval=30s --timeout=5s --start-period=5s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 8787) + '/api/health').then((r) => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "--experimental-strip-types", "--no-warnings=ExperimentalWarning", "server/server.ts"]
