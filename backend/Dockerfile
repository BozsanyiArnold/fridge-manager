# Build from the repository root to use the workspace lockfile.
FROM node:24-bookworm-slim AS base
WORKDIR /app
COPY package.json package-lock.json ./
COPY backend/package.json ./backend/

FROM base AS build
RUN npm ci --workspace backend --no-audit --no-fund
COPY backend/nest-cli.json backend/tsconfig*.json ./backend/
COPY backend/src ./backend/src
RUN npm run build --workspace backend

FROM base AS production
ENV NODE_ENV=production PORT=8080
RUN npm ci --workspace backend --omit=dev --no-audit --no-fund && npm cache clean --force
COPY --from=build /app/backend/dist ./backend/dist
USER node
EXPOSE 8080
CMD ["node", "backend/dist/main.js"]
