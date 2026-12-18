#!/bin/bash

./InstallDeps.sh

set -e
set -x

#load dep exports
#need to switch to game dir for Dockerfile weirdness
original_dir=$PWD
cd "$1"
. dependencies.sh
cd "$original_dir"


# update rust-g
if [ ! -d "rust-g" ]; then
	echo "Cloning rust-g..."
	git clone https://github.com/tgstation/rust-g
	cd rust-g
else
	echo "Fetching rust-g..."
	cd rust-g
	git fetch origin tag "$RUST_G_VERSION"
fi

echo "Deploying rust-g..."
git checkout --detach "refs/tags/$RUST_G_VERSION"
~/.cargo/bin/rustup toolchain install "$RUST_G_RUST_VERSION" --profile minimal --target i686-unknown-linux-gnu
env PKG_CONFIG_ALLOW_CROSS=1 ~/.cargo/bin/cargo "+$RUST_G_RUST_VERSION" build --locked --release --target=i686-unknown-linux-gnu
cp -f target/i686-unknown-linux-gnu/release/librust_g.so "$1/librust_g.so"
cd ..

#
cd "$original_dir"
# update dreamluau
if [ ! -d "dreamluau" ]; then
	echo "Cloning Dreamluau..."
	git clone https://github.com/tgstation/dreamluau
	cd dreamluau
else
	echo "Fetching Dreamluau..."
	cd dreamluau
	git fetch
fi

echo "Deploying Dreamluau..."
git checkout "$DREAMLUAU_VERSION"
~/.cargo/bin/rustup toolchain install "$DREAMLUAU_RUST_VERSION" --profile minimal --target i686-unknown-linux-gnu
env PKG_CONFIG_ALLOW_CROSS=1 ~/.cargo/bin/cargo "+$DREAMLUAU_RUST_VERSION" build --locked --release --target=i686-unknown-linux-gnu
cp -f target/i686-unknown-linux-gnu/release/libdreamluau.so "$1/libdreamluau.so"
cd ..

# compile tgui
echo "Compiling tgui..."
cd "$1"
env TG_BOOTSTRAP_CACHE="$original_dir" CBT_BUILD_MODE="TGS" tools/bootstrap/javascript.sh tools/build/build.ts
