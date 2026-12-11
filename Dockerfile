# syntax=docker/dockerfile:1
# node:24-alpine

FROM node:24-alpine@sha256:0b019592717d952c939500c73f855a8441f7b6d0b9ad4b4cdcaf086c7de477c4 AS build

WORKDIR /src
COPY package.json package-lock.json .npmrc ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:24-alpine@sha256:0b019592717d952c939500c73f855a8441f7b6d0b9ad4b4cdcaf086c7de477c4

LABEL org.opencontainers.image.title="moneta-web" \
      org.opencontainers.image.description="Web client for a personal expense ledger. It calls the engine on the same origin." \
      org.opencontainers.image.source="https://github.com/pirlruc/moneta-web" \
      org.opencontainers.image.url="https://github.com/pirlruc/moneta-web" \
      org.opencontainers.image.documentation="https://github.com/pirlruc/moneta-web/blob/main/README.md" \
      org.opencontainers.image.licenses="MIT" \
      org.opencontainers.image.version="0.1.0"

ARG REVISION=unknown
LABEL org.opencontainers.image.revision="${REVISION}"

RUN apk add --no-cache nginx=1.30.9-r0 \
    && rm -rf /usr/local/bin /usr/local/lib /usr/local/include /usr/local/share /sbin/apk

COPY nginx/nginx.conf /etc/nginx/nginx.conf
COPY nginx/default.conf /etc/nginx/conf.d/default.conf
COPY --from=build /src/dist /usr/share/nginx/html

USER nginx
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD ["/usr/bin/wget", "-q", "-O", "/dev/null", "http://127.0.0.1:8080/"]
ENTRYPOINT ["nginx"]
CMD ["-g", "daemon off;"]
