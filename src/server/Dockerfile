# Production image, built by the platform's Terraform from src/server (linux/amd64).
FROM node:22.21.1-alpine AS build
WORKDIR /app
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile
COPY . .
RUN pnpm run build

FROM node:22.21.1-alpine
WORKDIR /app
RUN corepack enable
# Plain HTTP/WS: Cloud Run terminates TLS (NODE_ENV != production would start a self-signed WSS).
ENV NODE_ENV=production \
    PORT=8080
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --prod --frozen-lockfile
COPY --from=build /app/dist ./dist
USER node
EXPOSE 8080
CMD ["node", "dist/index.js"]
