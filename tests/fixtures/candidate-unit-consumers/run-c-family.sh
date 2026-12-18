#!/bin/sh
# Exercise the loader's normal executable-relative lookup, with no compiler or library path.
set -eu
getconf GNU_LIBC_VERSION
uname -m
cp -R /input/client /tmp/first
for stage in first moved; do
  if test "$stage" = moved; then mv /tmp/first /tmp/moved; test ! -e /tmp/first; fi
  cd "/tmp/$stage"
  echo "$stage"
  sha256sum caller lib/*
  /lib64/ld-linux-x86-64.so.2 --list ./caller
  env -i PATH=/unavailable LC_ALL=C ./caller
done
