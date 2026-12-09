# syntax=docker/dockerfile:1
# check=error=true

FROM node:alpine
    WORKDIR /app
    ENV NODE_ENV=production

    RUN apk add --no-cache ffmpeg curl

    COPY package.json package-lock.json ./
    RUN --mount=type=bind,source=package.json,target=package.json \
        --mount=type=bind,source=package-lock.json,target=package-lock.json \
        --mount=type=cache,target=/root/.npm \
        npm ci --no-audit

    COPY ./ ./

    EXPOSE 8080
    CMD ["node", "src/index.ts"]

    HEALTHCHECK --interval=30s --timeout=30s --start-period=5s --retries=3 \
        CMD curl --fail -I http://127.0.0.1:8080/_health || exit 1
