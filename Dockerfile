# Public ECR mirror of the Docker Official Node image. CI runners are locked out of Docker Hub.
FROM public.ecr.aws/docker/library/node:22.23.5-alpine3.24 AS build
ENV NEXT_TELEMETRY_DISABLED=1
WORKDIR /app
COPY package.json package-lock.json .npmrc ./
RUN npm ci
COPY . .
# public/ may be empty, and git does not keep empty folders.
RUN mkdir -p public && npm run build && PATH="$PWD/node_modules/.bin:$PATH" node scripts/package-worker.mjs

FROM public.ecr.aws/docker/library/node:22.23.5-alpine3.24 AS runtime
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0
WORKDIR /app
# Files stay owned by root, so the app user cannot modify its own code.
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static
COPY --from=build /app/public ./public
USER node
# Exercise the standalone route without the build-stage compiler or sources.
RUN node server.js & pid=$!; sleep 3; \
  node -e "fetch('http://127.0.0.1:3000/serwist/sw.js').then(r => process.exit(r.ok && r.headers.get('service-worker-allowed') === '/' ? 0 : 1))"; \
  result=$?; kill "$pid"; exit "$result"
EXPOSE 3000
CMD ["node", "server.js"]
