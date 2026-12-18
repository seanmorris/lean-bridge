#!/bin/sh
# The caller receives only the installed JAR, compiled clients and normal JVM tooling.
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
    jar="/tmp/$stage/org/leanbridge/callables/1.0.0/callables-1.0.0.jar"
    sha256sum "$jar"
    for profile in java kotlin; do
      mkdir /tmp/unit-native
      main=UnitCaller
      if test "$profile" = kotlin; then main=UnitCallerKt; fi
      echo "$route $stage $profile"
      env -i HOME=/tmp/home PATH=/unavailable LC_ALL=C /input/jre/bin/java \
        -XX:ActiveProcessorCount=1 -Xmx96m -Djava.io.tmpdir=/tmp/unit-native \
        --enable-native-access=ALL-UNNAMED -cp "/tmp/$stage/classes:$jar:/input/kotlin-stdlib.jar" "$main"
      rm -r -- /tmp/unit-native
    done
  done
  rm -r -- /tmp/moved
done
