# syntax=docker/dockerfile:1
# The web app with the guide for agents (/llms.txt) and the API (/api/…), for a deployment such as Dokploy.
# The API runs in the Vite preview server: it serves dist/ and answers the API. A static host cannot answer the API.
# Node runs the server (the engine thread loads TypeScript files; Node 22.18 or later removes the types).
# Bun installs and builds; it is not in the image that runs.

FROM node:24-slim AS deps
COPY --from=oven/bun:1.4.4 /usr/local/bin/bun /usr/local/bin/bun
WORKDIR /app
# The package files first: this layer stays in the cache when only the source changes.
COPY --parents package.json bun.lock packages/*/package.json apps/*/package.json ./
RUN bun install --frozen-lockfile

FROM deps AS build
COPY . .
RUN bun run --filter @color/web build

FROM deps AS prod
RUN rm -rf node_modules apps/*/node_modules packages/*/node_modules && bun install --frozen-lockfile --production

FROM node:24-slim
WORKDIR /app
COPY --from=prod /app ./
COPY . .
COPY --from=build /app/apps/web/dist apps/web/dist
ENV NODE_ENV=production
# The domain of the deployment, for example color.example.com (comma-separated; .example.com also accepts its
# subdomains). Vite refuses a request for another host name (403); localhost and IP addresses are always accepted.
ENV __VITE_ADDITIONAL_SERVER_ALLOWED_HOSTS=""
EXPOSE 3000
WORKDIR /app/apps/web
# Vite writes its bundled config here at each start: the user of the server must own it.
RUN mkdir -p node_modules/.vite-temp && chown node:node node_modules/.vite-temp
USER node
CMD ["node", "node_modules/vite/bin/vite.js", "preview", "--port", "3000", "--strictPort"]
