# syntax=docker/dockerfile:1
# node:24-alpine
# nginxinc/nginx-unprivileged:1.28-alpine

FROM node:24-alpine@sha256:0b019592717d952c939500c73f855a8441f7b6d0b9ad4b4cdcaf086c7de477c4 AS build

WORKDIR /src
COPY package.json package-lock.json .npmrc ./
RUN npm ci
COPY . .
RUN npm run build

FROM nginxinc/nginx-unprivileged:1.28-alpine@sha256:7377697a821c131a924a7105fafbe7414db4e9fcc77a6f08f776f33f141ec3f8

LABEL org.opencontainers.image.title="moneta-web" \
      org.opencontainers.image.description="Web client for a personal expense ledger. It calls the engine on the same origin." \
      org.opencontainers.image.source="https://github.com/pirlruc/moneta-web" \
      org.opencontainers.image.url="https://github.com/pirlruc/moneta-web" \
      org.opencontainers.image.documentation="https://github.com/pirlruc/moneta-web/blob/main/README.md" \
      org.opencontainers.image.licenses="MIT" \
      org.opencontainers.image.version="0.1.0"

ARG REVISION=unknown
LABEL org.opencontainers.image.revision="${REVISION}"

COPY nginx/default.conf /etc/nginx/conf.d/default.conf
COPY --from=build /src/dist /usr/share/nginx/html

USER 101
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD ["/usr/bin/wget", "-q", "-O", "/dev/null", "http://127.0.0.1:8080/"]
ENTRYPOINT ["nginx"]
CMD ["-g", "daemon off;"]
