# The web app with the guide for agents (/llms.txt) and the local API (/api/…), for a deployment such as Dokploy.
# The API runs in the Vite preview server: it builds the app, serves dist/ and answers the API.
# Node runs the server (the engine thread loads TypeScript files; Node 22.18 or later removes the types). Bun installs and builds.
FROM node:24-slim
COPY --from=oven/bun:1.4 /usr/local/bin/bun /usr/local/bin/bun
WORKDIR /app

# The dependencies first: this layer stays in the cache when only the source changes.
COPY package.json bun.lock ./
COPY apps/web/package.json apps/web/
COPY packages/engine/package.json packages/engine/
COPY packages/base-radix/package.json packages/base-radix/
COPY packages/benchmark/package.json packages/benchmark/
COPY packages/cli/package.json packages/cli/
RUN bun install --frozen-lockfile

COPY . .
RUN bun run --filter @color/web build

ENV NODE_ENV=production
# The domain of the deployment, for example color.example.com (comma-separated for more than one).
ENV ALLOWED_HOSTS=""
EXPOSE 3000
WORKDIR /app/apps/web
CMD ["node", "node_modules/vite/bin/vite.js", "preview", "--host", "0.0.0.0", "--port", "3000", "--strictPort"]
