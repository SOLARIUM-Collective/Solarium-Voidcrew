#!/bin/bash
set -euo pipefail

mkdir -p "$HOME/BYOND"
bash tools/ci/download_byond.sh linux "$HOME/BYOND/byond.zip"
# Only the verified archive is cached. Re-extract the installation before running any code.
rm -rf -- "$HOME/BYOND/byond"
unzip -q "$HOME/BYOND/byond.zip" -d "$HOME/BYOND"
make -C "$HOME/BYOND/byond" here
