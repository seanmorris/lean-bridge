#!/bin/sh
# Only the stock Maven classpath, compiled consumers and a minimal JRE enter this container.
set -eu
umask 077
getconf GNU_LIBC_VERSION
uname -m
/input/jre/bin/java -XX:ActiveProcessorCount=1 --version
mkdir /tmp/home
for route in ordinary-source reviewed-ir; do
  cp -R "/input/$route" /tmp/first
  for stage in first moved; do
    if test "$stage" = moved; then mv /tmp/first /tmp/moved; test ! -e /tmp/first; fi
    root="/tmp/$stage"
    jar="$root/org/leanbridge/callables/1.0.0/callables-1.0.0.jar"
    stdlib="$root/org/jetbrains/kotlin/kotlin-stdlib/2.2.0/kotlin-stdlib-2.2.0.jar"
    annotations="$root/org/jetbrains/annotations/13.0/annotations-13.0.jar"
    sha256sum "$jar" "$stdlib" "$annotations"
    for profile in java kotlin; do
      mkdir /tmp/unit-native
      main=UnitCaller
      if test "$profile" = kotlin; then main=UnitCallerKt; fi
      echo "$route $stage $profile"
      env -i HOME=/tmp/home PATH=/unavailable LC_ALL=C /input/jre/bin/java \
        -XX:ActiveProcessorCount=1 -Xmx96m -Djava.io.tmpdir=/tmp/unit-native \
        --enable-native-access=ALL-UNNAMED -cp "$root/classes:$jar:$stdlib:$annotations" "$main"
      rmdir /tmp/unit-native 2>/dev/null || rm -r -- /tmp/unit-native
    done
  done
  rm -r -- /tmp/moved
done
