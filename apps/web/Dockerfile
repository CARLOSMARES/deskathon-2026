FROM node:22-alpine AS build

WORKDIR /app

RUN corepack enable && corepack prepare pnpm@12.29.0 --activate

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/web/package.json apps/web/package.json
COPY packages/shared-js/package.json packages/shared-js/package.json
RUN pnpm install --frozen-lockfile

COPY apps/web/ apps/web/
COPY packages/shared-js/ packages/shared-js/
RUN pnpm --filter @deskathon/web build

FROM nginx:stable-alpine

COPY apps/web/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/apps/web/dist/ /usr/share/nginx/html/

EXPOSE 80
