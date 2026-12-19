#!/bin/bash
set -euo pipefail

platform=${1:-windows}
destination=${2:-C:/byond.zip}
requested_major=${BYOND_MAJOR:-}
requested_minor=${BYOND_MINOR:-}
source dependencies.sh

case "$platform" in
  linux) archive_suffix=_byond_linux.zip; expected_sha256=$BYOND_LINUX_SHA256 ;;
  windows) archive_suffix=_byond.zip; expected_sha256=$BYOND_WINDOWS_SHA256 ;;
  *) echo "Unsupported BYOND archive platform: $platform" >&2; exit 1 ;;
esac

major=${requested_major:-$BYOND_MAJOR}
minor=${requested_minor:-$BYOND_MINOR}
if [[ ! "$major" =~ ^[0-9]+$ || ! "$minor" =~ ^[0-9]+$ ]]; then
  echo 'BYOND version must be numeric.' >&2
  exit 1
fi
if [[ "$major.$minor" != "$BYOND_MAJOR.$BYOND_MINOR" ]]; then
  expected_sha256=${BYOND_ARCHIVE_SHA256:-}
fi
if [[ ! "$expected_sha256" =~ ^[0-9a-f]{64}$ ]]; then
  echo "A trusted lowercase SHA-256 is required for BYOND $major.$minor ($platform)." >&2
  exit 1
fi

archive_matches() {
  local digest
  digest=$(sha256sum < "$1") || return 1
  [[ "${digest%% *}" == "$expected_sha256" ]]
}

if [[ -f "$destination" ]] && archive_matches "$destination"; then
  echo "Using verified BYOND $major.$minor archive ($platform)."
  exit 0
fi

temp_archive=$(mktemp -- "${destination}.XXXXXX")
trap 'rm -f -- "$temp_archive"' EXIT

archive_name="$major.$minor$archive_suffix"
download_urls=(
  "https://www.byond.com/download/build/$major/$archive_name"
  "https://byond-builds.dm-lang.org/$major/$archive_name"
)
for url in "${download_urls[@]}"; do
  echo "Downloading BYOND $major.$minor ($platform) from $url"
  if ! curl -q --fail --silent --show-error --location --proto '=https' --proto-redir '=https' \
    -H 'User-Agent: tgstation/1.0 CI Script' -o "$temp_archive" "$url"; then
    continue
  fi
  if archive_matches "$temp_archive"; then
    mv -f -- "$temp_archive" "$destination"
    exit 0
  fi
  echo "SHA-256 mismatch for BYOND $major.$minor ($platform) from $url." >&2
done

echo "Could not download a verified BYOND $major.$minor archive ($platform)." >&2
exit 1
