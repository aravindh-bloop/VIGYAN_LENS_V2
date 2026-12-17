# The VIGYAN LENS server image (used by Render): the API, the voice-tutor relay, and the web build for browser testing.
FROM node:24-slim AS build
RUN npm i -g pnpm@9.4.0
WORKDIR /app
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml tsconfig.base.json ./
COPY packages/shared/package.json packages/shared/
COPY apps/server/package.json apps/server/
COPY apps/web/package.json apps/web/
RUN pnpm install --frozen-lockfile --ignore-scripts
COPY packages ./packages
COPY apps ./apps
RUN pnpm --filter @vigyan/web build && pnpm --filter @vigyan/server build

FROM node:24-slim
RUN npm i -g pnpm@9.4.0
WORKDIR /app
ENV NODE_ENV=production
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml ./
COPY packages/shared/package.json packages/shared/
COPY apps/server/package.json apps/server/
COPY apps/web/package.json apps/web/
RUN pnpm install --frozen-lockfile --prod --filter @vigyan/server...
COPY --from=build /app/apps/server/dist ./apps/server/dist
COPY --from=build /app/apps/web/dist ./apps/web/dist
COPY --from=build /app/apps/server/packs ./apps/server/packs
COPY --from=build /app/apps/server/pack-sources ./apps/server/pack-sources
WORKDIR /app/apps/server
ENV PORT=8080 WEB_DIST=/app/apps/web/dist DATA_DIR=/tmp/vigyan-data
EXPOSE 8080
CMD ["node", "dist/index.mjs"]
