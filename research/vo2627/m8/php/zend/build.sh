#!/usr/bin/env bash
# Build the extension against one installed package.
#   bash build.sh PACKAGE_ROOT OUTPUT.so
# PACKAGE_ROOT holds include and lib. PHP_CONFIG names the php-config of the
# PHP that will load the module, and CC the C compiler.
#
# The module is linked with -z nodelete. PHP calls dlclose on every extension
# when the process shuts down. Without the flag that unmaps the Lean runtime
# while one of its threads is still running, and the process can end with
# signal 11.
#
# Two controls can be built from the same source:
#   VOZEND_FLAGS=-DVOZEND_UNGUARDED  leaves out the two guards against a longjmp
#   VOZEND_UNLOADABLE=1              leaves out -z nodelete
set -euo pipefail
package=$(cd "$1" && pwd)
output=$2
config=${PHP_CONFIG:-php-config}
link=-Wl,-z,nodelete
if [[ ${VOZEND_UNLOADABLE:-} == 1 ]]; then link=; fi
# shellcheck disable=SC2046,SC2086
"${CC:-cc}" -std=gnu11 -O2 -fPIC -shared -Wall -Wextra -Werror -Wno-unused-parameter ${VOZEND_FLAGS:-} \
  $("$config" --includes) -I"$package/include" "$(dirname "$0")/vozend.c" \
  -L"$package/lib" -lvo_copies -lvo_views -Wl,-rpath,"$package/lib" $link -o "$output"
