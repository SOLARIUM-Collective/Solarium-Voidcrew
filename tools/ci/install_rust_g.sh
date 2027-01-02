#!/usr/bin/env bash
set -euo pipefail

source dependencies.sh

mkdir -p ~/.byond/bin
stage=$(mktemp -d -- "$HOME/.byond/bin/rust-g.XXXXXX")
trap 'rm -rf -- "$stage"' EXIT
download="$stage/librust_g.so"
curl -q --fail --silent --show-error --location --proto '=https' --proto-redir '=https' \
  -o "$download" "https://github.com/tgstation/rust-g/releases/download/$RUST_G_BINARY_RELEASE/librust_g.so"
if ! printf '%s  %s\n' "$RUST_G_LINUX_SHA256" "$download" | sha256sum --check --status; then
  echo 'SHA-256 mismatch for the Linux rust-g release.' >&2
  exit 1
fi
chmod +x "$download"

# A verified release asset can still contain a build from before the version bump.
# Probe the staged file directly so another installed copy cannot mask a mismatch.
if command -v DreamMaker >/dev/null && command -v DreamDaemon >/dev/null; then
  (
    cd "$stage"
    cat > verify.dm <<'DM'
/world/New()
    ..()
    spawn(1)
        var/version = call_ext("./librust_g.so", "get_version")()
        text2file(version, "version.txt")
        del(world)
DM
    DreamMaker verify.dm
    timeout 90s DreamDaemon verify.dmb -trusted -invisible -close
    version=$(cat version.txt)
    if [[ "$version" != "$RUST_G_VERSION" ]]; then
      echo "rust-g release $RUST_G_BINARY_RELEASE reports $version, expected $RUST_G_VERSION." >&2
      exit 1
    fi
    echo "Verified rust-g runtime $version."
  )
else
  ldd "$download"
fi
mv -f -- "$download" "$HOME/.byond/bin/librust_g.so"
