#!/usr/bin/env bash
# Fetch the tree we will build, not a moving default branch or a partial
# checkout that can make network requests while materializing its files.
set -euo pipefail
repo=$1
url=$2
pin=$3
[[ $# == 3 && $pin =~ ^[0-9a-f]{40}$ ]] || exit 2

if [[ ! -d "$repo/.git" ]]; then
  mkdir -p "$repo"
  if [[ -n $(ls -A "$repo") ]]; then
    echo "Refusing to initialize nonempty source directory: $repo" >&2
    exit 1
  fi
  git init --quiet "$repo"
  git -C "$repo" remote add origin "$url"
fi
cd "$repo"
# A restored, already checked-out toolchain needs no GitHub connection.
if [[ $(git rev-parse --verify -q HEAD) == "$pin" ]]; then exit 0; fi

for attempt in 1 2 3; do
  status=0
  timeout -k 10 240 git -c http.version=HTTP/1.1 fetch --no-tags --no-recurse-submodules \
    --depth=1 --no-filter "$url" "$pin" || status=$?
  if (( status == 0 )); then
    [[ $(git rev-parse --verify 'FETCH_HEAD^{commit}') == "$pin" ]] || {
      echo "Source revision differs from the required commit $pin" >&2
      exit 1
    }
    exit 0
  fi
  if (( attempt == 3 )); then exit "$status"; fi
  echo "Fetch $pin failed ($status); retrying after attempt $attempt of 3" >&2
  sleep "$((attempt * 3))"
done
