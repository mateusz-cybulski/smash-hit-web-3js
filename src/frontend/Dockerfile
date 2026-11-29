# Production image, built by the platform's Terraform from src/frontend (linux/amd64).
FROM node:22.21.1-alpine AS build
WORKDIR /app
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile
COPY . .
RUN pnpm run build

FROM node:22.21.1-alpine
WORKDIR /app
ENV NODE_ENV=production \
    PORT=8080
RUN npm install -g serve@14
COPY --from=build --chown=node:node /app/dist ./dist
USER node
EXPOSE 8080
# Cloud Run gives SERVER_URL (the WebSocket service's domain) only at runtime, so it reaches the
# browser through dist/config.js, written at startup, not through a Vite build-time variable.
CMD ["sh", "-c", "node -e \"require('fs').writeFileSync('dist/config.js', 'window.__APP_CONFIG__ = ' + JSON.stringify({ serverUrl: process.env.SERVER_URL || '' }) + ';\\n')\" && exec serve -s dist -l tcp://0.0.0.0:${PORT}"]
