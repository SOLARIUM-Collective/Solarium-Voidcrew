#!/bin/sh

#Project dependencies file
#Final authority on what's required to fully build the project

# byond version. Also must be updated in .tgs.yml
export BYOND_MAJOR=516
export BYOND_MINOR=1687
# SHA-256 of the HTTPS release archives from www.byond.com/download/build/516/.
export BYOND_LINUX_SHA256=8e65eb7063a0fdf0091f60599d0020f0c3a936e93b17441869c897d85ec6a1cd
export BYOND_WINDOWS_SHA256=9deb2704a818aa034d4b562b391a047fe0a5b3ff07e0dd85d4a6ec938cc0c5fe

#rust_g git tag
export RUST_G_VERSION=7.0.0
export RUST_G_COMMIT=7ba42e2cb84c0fe28862b830d95fa095933f86f4
export RUST_G_LINUX_SHA256=380bfd23e56f8574bca25760866c77f6e5040a4ca3107a6587a5dafae21caccf
export RUST_G_RUST_VERSION=1.93.1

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

