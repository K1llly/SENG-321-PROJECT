# Stage 1: install dependencies, generate Prisma client and compile TypeScript
FROM node:20-alpine AS build

WORKDIR /app

# OpenSSL is required by Prisma on Alpine Linux
RUN apk add --no-cache openssl

COPY package.json package-lock.json ./
COPY prisma ./prisma
RUN npm ci

COPY tsconfig.json ./
COPY src ./src
RUN npm run build

# Stage 2: runtime image (includes Prisma CLI + tsx for automatic migrations and optional seed)
FROM node:20-alpine AS runner

WORKDIR /app

RUN apk add --no-cache openssl

ENV NODE_ENV=production

COPY package.json package-lock.json ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY prisma ./prisma
COPY api/seng321-project.yaml ./api/seng321-project.yaml
COPY docker-entrypoint.sh ./docker-entrypoint.sh

# Normalize line endings in case the repository was checked out with CRLF on Windows
RUN sed -i 's/\r$//' /app/docker-entrypoint.sh && chmod +x /app/docker-entrypoint.sh

EXPOSE 3000

HEALTHCHECK --interval=10s --timeout=5s --start-period=20s --retries=5 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 3000) + '/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

ENTRYPOINT ["/app/docker-entrypoint.sh"]
