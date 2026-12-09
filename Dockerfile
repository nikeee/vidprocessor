# syntax=docker/dockerfile:1
# check=error=true

FROM node:alpine AS builder
    WORKDIR /usr/app
    RUN --mount=type=bind,source=package.json,target=package.json \
        --mount=type=bind,source=package-lock.json,target=package-lock.json \
        --mount=type=cache,target=/root/.npm \
        npm ci --no-audit
    COPY ./ ./
    RUN --mount=type=bind,source=package.json,target=package.json \
        node --run build

FROM node:alpine
    WORKDIR /app
    ENV NODE_ENV=production

    RUN apk add --no-cache curl

    COPY package.json package-lock.json ./
    RUN --mount=type=bind,source=package.json,target=package.json \
        --mount=type=bind,source=package-lock.json,target=package-lock.json \
        --mount=type=cache,target=/root/.npm \
        npm ci --no-audit

    COPY --from=builder /usr/app/dist /app/dist

    EXPOSE 8080
    CMD ["node", "dist/index.js"]

    HEALTHCHECK --interval=30s --timeout=30s --start-period=5s --retries=3 \
        CMD curl --fail -I http://localhost:8080/_health || exit 1
