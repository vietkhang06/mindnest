FROM node:22-alpine AS dependencies
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

FROM dependencies AS build
COPY tsconfig.json ./
COPY src ./src
RUN npm run build

FROM node:22-alpine AS runtime
ENV NODE_ENV=production
WORKDIR /app
RUN addgroup -S -g 10001 mindnest && adduser -S -u 10001 -G mindnest mindnest
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund && npm cache clean --force
COPY --from=build --chown=mindnest:mindnest /app/dist ./dist
COPY --chown=mindnest:mindnest migrations ./migrations
USER 10001:10001
EXPOSE 38701
CMD ["node", "dist/server.js"]
