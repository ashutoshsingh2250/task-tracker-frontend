# Public ECR mirror of the Docker Official Node image. CI runners are locked out of Docker Hub.
FROM public.ecr.aws/docker/library/node:22.23.5-alpine3.24 AS build
ENV NEXT_TELEMETRY_DISABLED=1
WORKDIR /app
COPY package.json package-lock.json .npmrc ./
RUN npm ci
COPY . .
# public/ may be empty, and git does not keep empty folders.
RUN mkdir -p public && npm run build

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
EXPOSE 3000
CMD ["node", "server.js"]
