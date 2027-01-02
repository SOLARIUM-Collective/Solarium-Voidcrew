#!/bin/bash
set -euo pipefail

mkdir -p "$HOME/BYOND"
bash tools/ci/download_byond.sh linux "$HOME/BYOND/byond.zip"
# Only the verified archive is cached. Re-extract the installation before running any code.
rm -rf -- "$HOME/BYOND/byond"
unzip -q "$HOME/BYOND/byond.zip" -d "$HOME/BYOND"
# BYOND's makefile uses $(PWD) for the install path, which make -C leaves unchanged.
byond_dir="$HOME/BYOND/byond"
(cd "$byond_dir" && make here)

# byondsetup reads both variables even on a fresh runner with nounset enabled.
: "${LD_LIBRARY_PATH:=}" "${MANPATH:=}"
source "$byond_dir/bin/byondsetup"
if [[ ${BYOND_SYSTEM:-} != "$byond_dir" || $(command -v DreamMaker) != "$byond_dir/bin/DreamMaker" ]]; then
  echo "BYOND setup failed to put $byond_dir/bin/DreamMaker first on PATH." >&2
  exit 1
fi
