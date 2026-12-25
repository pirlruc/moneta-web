# syntax=docker/dockerfile:1
# node:24-alpine

FROM node:24-alpine@sha256:deb5d6677935319519001805859a80efb24b45a7e9e291f574809f3b938eba6f AS build

WORKDIR /src
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

# The health probe is one static program. Its failure cases run here, for each platform that
# is built, and they use the loopback address only.
FROM node:24-alpine@sha256:deb5d6677935319519001805859a80efb24b45a7e9e291f574809f3b938eba6f AS probe

RUN apk add --no-cache gcc=15.2.0-r9 musl-dev=1.2.6-r7 fortify-headers=3.0.2-r0
WORKDIR /probe
COPY docker/healthcheck.c docker/healthcheck_test.c ./
RUN case "$(uname -m)" in x86_64) branch=-fcf-protection=full ;; aarch64) branch=-mbranch-protection=standard ;; *) exit 1 ;; esac \
    && set -- -std=c17 -D_DEFAULT_SOURCE -O2 -U_FORTIFY_SOURCE -D_FORTIFY_SOURCE=2 -Wall -Wextra -Werror \
        -fstack-protector-strong -fstack-clash-protection "${branch}" \
        -fPIE -static-pie -Wl,-z,relro,-z,now,-z,noexecstack -s \
    && gcc "$@" healthcheck.c -o healthcheck \
    && gcc "$@" healthcheck_test.c -o healthcheck_test
RUN --network=none ./healthcheck_test ./healthcheck

# The runtime root holds nginx and the libraries that it loads. The package list stays, so a
# scanner sees every package.
FROM node:24-alpine@sha256:deb5d6677935319519001805859a80efb24b45a7e9e291f574809f3b938eba6f AS rootfs

RUN mkdir -p /rootfs/etc/apk /rootfs/tmp \
    && cp -a /etc/apk/repositories /etc/apk/keys /rootfs/etc/apk/ \
    && apk add --root=/rootfs --initdb --no-cache --no-scripts \
        alpine-release=3.25.1-r0 \
        musl=1.2.6-r7 \
        libcrypto3=3.5.10-r0 \
        libssl3=3.5.10-r0 \
        pcre2=10.49-r0 \
        zlib=1.4-r0 \
        nginx=1.30.9-r0

# The nginx package asks for /bin/sh, which only its install scripts use. BusyBox is a shell
# under each of its names, so its files and its package records all go.
RUN apk --root=/rootfs info -q -L busybox busybox-binsh ssl_client > /tmp/shell-files \
    && sed -n 's|^..*|/rootfs/&|p' /tmp/shell-files > /tmp/shell-paths \
    && xargs rm -- < /tmp/shell-paths \
    && awk 'BEGIN { RS = ""; ORS = "\n\n" } !/(^|\n)P:(busybox|busybox-binsh|ssl_client)(\n|$)/' \
        /rootfs/lib/apk/db/installed > /tmp/installed \
    && cat /tmp/installed > /rootfs/lib/apk/db/installed \
    && rm -rf /rootfs/etc/apk/keys /rootfs/etc/apk/repositories /rootfs/var/cache/apk \
        /rootfs/lib/apk/db/scripts.tar.gz /rootfs/lib/apk/db/triggers \
        /rootfs/etc/nginx/nginx.conf /rootfs/etc/nginx/http.d \
        /rootfs/usr/share/nginx /rootfs/var/lib/nginx/html \
    && printf 'root:x:0:0:root:/root:/sbin/nologin\nnginx:x:101:102:nginx:/var/lib/nginx:/sbin/nologin\n' \
        > /rootfs/etc/passwd \
    && printf 'root:x:0:\nnginx:x:102:\n' > /rootfs/etc/group \
    && chmod 1777 /rootfs/tmp \
    && mkdir /rootfs/etc/nginx/conf.d \
    && find /rootfs -type f -perm /6000 -exec chmod a-s {} +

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

# Every file belongs to root, so the runtime user cannot change what it serves or runs.
COPY --from=rootfs /rootfs/ /
COPY --from=probe --chmod=755 /probe/healthcheck /usr/bin/moneta-healthcheck
# A directory that COPY --chmod creates gets the mode of the files, so conf.d exists already.
COPY --chmod=644 nginx/nginx.conf nginx/security-headers.conf /etc/nginx/
COPY --chmod=644 nginx/default.conf /etc/nginx/conf.d/default.conf
COPY --from=build /src/dist /usr/share/nginx/html

USER 101:102
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD ["/usr/bin/moneta-healthcheck"]
# -e names the log for the time before the configuration is read.
ENTRYPOINT ["nginx", "-e", "stderr"]
CMD ["-g", "daemon off;"]
