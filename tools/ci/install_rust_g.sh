#!/usr/bin/env bash
set -euo pipefail

source dependencies.sh

mkdir -p ~/.byond/bin
download=$(mktemp -- "$HOME/.byond/bin/librust_g.so.XXXXXX")
trap 'rm -f -- "$download"' EXIT
curl -q --fail --silent --show-error --location --proto '=https' --proto-redir '=https' \
  -o "$download" "https://github.com/tgstation/rust-g/releases/download/$RUST_G_VERSION/librust_g.so"
if ! printf '%s  %s\n' "$RUST_G_LINUX_SHA256" "$download" | sha256sum --check --status; then
  echo 'SHA-256 mismatch for the Linux rust-g release.' >&2
  exit 1
fi
mv -f -- "$download" "$HOME/.byond/bin/librust_g.so"
chmod +x ~/.byond/bin/librust_g.so
ldd ~/.byond/bin/librust_g.so
