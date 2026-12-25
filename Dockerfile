# syntax=docker/dockerfile:1
# node:24-alpine

FROM node:24-alpine@sha256:deb5d6677935319519001805859a80efb24b45a7e9e291f574809f3b938eba6f AS build

WORKDIR /src
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:24-alpine@sha256:deb5d6677935319519001805859a80efb24b45a7e9e291f574809f3b938eba6f AS runtime

# The base image ships busybox 1.38.0-r9, which has CVE-2026-124747. The final stage copies it.
RUN apk add --no-cache nginx=1.30.9-r0 busybox=1.38.0-r13
COPY nginx/nginx.conf /etc/nginx/nginx.conf
COPY nginx/default.conf /etc/nginx/conf.d/default.conf
COPY --from=build /src/dist /usr/share/nginx/html
RUN mkdir -p /export/lib /export/usr/lib /export/usr/sbin /export/usr/bin /export/tmp /export/etc /export/usr/share/nginx \
    && cp -a /usr/sbin/nginx /export/usr/sbin/nginx \
    && cp -a /bin/busybox /export/usr/bin/wget \
    && cp -a /lib/ld-musl-*.so.1 /export/lib/ \
    && cp -aL /usr/lib/libpcre2-8.so.0 /usr/lib/libssl.so.3 /usr/lib/libcrypto.so.3 /usr/lib/libz.so.1 /export/usr/lib/ \
    && cp -a /etc/passwd /etc/group /export/etc/ \
    && cp -a /etc/nginx /export/etc/nginx \
    && cp -a /usr/share/nginx/html /export/usr/share/nginx/html \
    && chmod 1777 /export/tmp

FROM scratch

LABEL org.opencontainers.image.title="moneta-web" \
      org.opencontainers.image.description="Web client for a personal expense ledger. It calls the engine on the same origin." \
      org.opencontainers.image.source="https://github.com/pirlruc/moneta-web" \
      org.opencontainers.image.url="https://github.com/pirlruc/moneta-web" \
      org.opencontainers.image.documentation="https://github.com/pirlruc/moneta-web/blob/main/README.md" \
      org.opencontainers.image.licenses="MIT" \
      org.opencontainers.image.version="0.1.0"

ARG REVISION=unknown
LABEL org.opencontainers.image.revision="${REVISION}"

COPY --from=runtime /export/ /
USER nginx
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD ["/usr/bin/wget", "-q", "-O", "/dev/null", "http://127.0.0.1:8080/"]
ENTRYPOINT ["nginx"]
CMD ["-g", "daemon off;"]
