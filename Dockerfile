# BYOND and rust-g run as i386 binaries in this amd64 image.
FROM ubuntu:24.04@sha256:168a88cc61bdd95c8f871e3903d4e0a525e340c2b28a70dadd6d1503ecc7c391 AS base
RUN test "$(dpkg --print-architecture)" = amd64 \
    && dpkg --add-architecture i386 \
    && apt-get update \
    && apt-get install -y --no-install-recommends \
        ca-certificates

# byond = base + byond installed globally
FROM base AS byond
WORKDIR /byond

RUN apt-get install -y --no-install-recommends \
        libcurl4t64:i386 \
        curl \
        unzip \
        make \
        libstdc++6:i386

COPY dependencies.sh tools/ci/download_byond.sh ./

RUN bash ./download_byond.sh linux byond.zip \
    && unzip byond.zip \
    && cd byond \
    && sed -i 's|install:|&\n\tmkdir -p $(MAN_DIR)/man6|' Makefile \
    && make install \
    && chmod 644 /usr/local/byond/man/man6/* \
    && apt-get purge -y --auto-remove curl unzip make \
    && cd .. \
    && rm -rf byond byond.zip

# build = byond + tgstation compiled and deployed to /deploy
FROM byond AS build
WORKDIR /tgstation

RUN apt-get install -y --no-install-recommends \
        curl \
        unzip

COPY dependencies.sh ./
RUN . ./dependencies.sh \
    && curl -q --fail --silent --show-error --location --proto '=https' --proto-redir '=https' \
        -o /tmp/bun.zip "https://github.com/oven-sh/bun/releases/download/bun-v${BUN_VERSION}/bun-linux-x64.zip" \
    && printf '%s  %s\n' "$BUN_LINUX_X64_SHA256" /tmp/bun.zip | sha256sum --check \
    && unzip -p /tmp/bun.zip bun-linux-x64/bun > /usr/local/bin/bun \
    && chmod 755 /usr/local/bin/bun \
    && rm -f /tmp/bun.zip

COPY . .

RUN tools/build/build.sh \
    && tools/deploy.sh /deploy

# rust = base + rustc and i686 target
FROM base AS rust
COPY dependencies.sh ./
RUN . ./dependencies.sh \
    && apt-get install -y --no-install-recommends \
        curl \
    && curl -q --fail --silent --show-error --location --proto '=https' --proto-redir '=https' \
        -o /tmp/rustup-init https://static.rust-lang.org/rustup/archive/1.28.2/x86_64-unknown-linux-gnu/rustup-init \
    && printf '%s  %s\n' 20a06e644b0d9bd2fbdbfd52d42540bdde820ea7df86e92e533c073da0cdd43c /tmp/rustup-init | sha256sum --check \
    && chmod 755 /tmp/rustup-init \
    && /tmp/rustup-init -y --profile minimal --default-toolchain "$RUST_G_RUST_VERSION" --target i686-unknown-linux-gnu \
    && rm -f /tmp/rustup-init

# rust_g = base + rust_g compiled to /rust_g
FROM rust AS rust_g
WORKDIR /rust_g

RUN apt-get install -y --no-install-recommends \
        pkg-config \
        libssl-dev:i386 \
        gcc-multilib \
        git \
    && git init \
    && git remote add origin https://github.com/tgstation/rust-g

COPY dependencies.sh .

RUN . ./dependencies.sh \
    && git fetch --depth 1 origin "${RUST_G_COMMIT}" \
    && git checkout --detach FETCH_HEAD \
    && test "$(git rev-parse HEAD)" = "$RUST_G_COMMIT" \
    && env PKG_CONFIG_ALLOW_CROSS=1 PKG_CONFIG_LIBDIR=/usr/lib/i386-linux-gnu/pkgconfig:/usr/share/pkgconfig \
        ~/.cargo/bin/cargo "+$RUST_G_RUST_VERSION" build --locked --release --target i686-unknown-linux-gnu

# final = byond + runtime deps + rust_g + build
FROM byond
WORKDIR /tgstation

RUN apt-get install -y --no-install-recommends \
        libssl3t64:i386 \
        zlib1g:i386

COPY --from=build /deploy ./
COPY --from=rust_g /rust_g/target/i686-unknown-linux-gnu/release/librust_g.so ./librust_g.so

VOLUME [ "/tgstation/config", "/tgstation/data" ]
ENTRYPOINT [ "DreamDaemon", "tgstation.dmb", "-port", "1337", "-trusted", "-close", "-verbose" ]
EXPOSE 1337
