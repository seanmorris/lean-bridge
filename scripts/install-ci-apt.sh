#!/usr/bin/env bash
# Download into apt's signed package cache before touching dpkg. A slow
# transfer can be retried safely; an interrupted post-install script cannot.
set -euo pipefail
(( $# )) || exit 2
packages=()
for package in "$@"; do
  [[ $package =~ ^[a-z0-9][a-z0-9.+-]+$ ]] || exit 2
  if [[ $package == maven ]] && version=$(timeout -k 2 10 mvn -B --version 2>/dev/null) \
    && [[ $version == "Apache Maven 3.9.11 ("* ]]; then
    echo "Using the runner's Maven 3.9.11"
    continue
  fi
  if [[ $(dpkg-query -W -f='${db:Status-Status}' "$package" 2>/dev/null) != installed ]]; then
    packages+=("$package")
  fi
done
(( ${#packages[@]} )) || exit 0

download() {
  sudo -n timeout -k 10 90 apt-get update &&
    sudo -n timeout -k 10 300 apt-get --download-only install -y "${packages[@]}"
}
if ! download; then
  echo "::warning::apt download failed; retrying once before installation"
  bash "$(dirname "${BASH_SOURCE[0]}")/prefer-ubuntu-archive.sh"
  download
fi
sudo -n timeout -k 10 240 apt-get --no-download install -y "${packages[@]}"
