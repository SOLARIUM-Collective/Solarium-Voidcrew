#!/bin/sh

#Project dependencies file
#Final authority on what's required to fully build the project

# byond version. Also must be updated in .tgs.yml
export BYOND_MAJOR=516
export BYOND_MINOR=1687
# SHA-256 of the HTTPS release archives from www.byond.com/download/build/516/.
export BYOND_LINUX_SHA256=8f43564407bb3117827f6727a6192ecaffa3538af76742b2fcd083f1cccf4d8a
export BYOND_WINDOWS_SHA256=6a69818d8216e089d5c16506659a8883d8ccf06a673a2dd9f7c0777e81bcd9a4

# rust-g source tag and expected get_version() result (Docker and Linux TGS).
export RUST_G_VERSION=7.0.0
export RUST_G_COMMIT=7ba42e2cb84c0fe28862b830d95fa095933f86f4
export RUST_G_RUST_VERSION=1.93.1
# Upstream release.yml packages master builds. The 7.0.0 binaries report
# 6.2.0. The 7.1.0 binaries report 7.0.0. Verify both platforms on upgrades.
export RUST_G_BINARY_RELEASE=7.1.0
export RUST_G_LINUX_SHA256=af4bd8796db635c0684976b73f68dfe3252e0b7e2bc336d516cba1e19bf4ce5b

# node version
export NODE_VERSION_LTS=22.11.0

# Bun version
export BUN_VERSION=1.2.16
export BUN_LINUX_X64_SHA256=f8311d8d7caa0d938c6c4cecf0a600e5e9ce4e275a411e38a2e9f8c77d0c1002

# SpacemanDMM git tag
export SPACEMAN_DMM_VERSION=suite-1.10

# Python version for mapmerge and other tools
export PYTHON_VERSION=3.9.0

#dreamluau repo
export DREAMLUAU_REPO="tgstation/dreamluau"

#dreamluau git tag
export DREAMLUAU_VERSION=0.1.2
# Dreamluau 0.1.2 dependencies rely on the never type fallback before Rust 1.100.
export DREAMLUAU_RUST_VERSION=1.93.1

#hypnagogic repo
export CUTTER_REPO=spacestation13/hypnagogic

#hypnagogic git tag
export CUTTER_VERSION=v4.0.0
export CUTTER_LINUX_SHA256=4085c341695ce4ecbfcfa90d06acae2eb61a39e21d6a5b6df0794ee40a6fc52b
export CUTTER_WINDOWS_SHA256=4c56431d75c8b7e467fbb788f92e117746d146c492e75b04be10e147e288e119

