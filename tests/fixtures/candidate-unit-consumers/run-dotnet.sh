#!/bin/sh
# Run only the installed application and stock .NET runtime in each deployment.
set -eu
getconf GNU_LIBC_VERSION
uname -m
mkdir /tmp/home
cp -R /input/client /tmp/first
for stage in first moved; do
  if test "$stage" = moved; then mv /tmp/first /tmp/moved; test ! -e /tmp/first; fi
  echo "$stage"
  cd "/tmp/$stage"
  env -i HOME=/tmp/home PATH=/unavailable LC_ALL=C DOTNET_PROCESSOR_COUNT=1 \
    DOTNET_SYSTEM_GLOBALIZATION_INVARIANT=1 DOTNET_EnableDiagnostics=0 \
    /input/runtime/dotnet UnitCaller.dll
done
