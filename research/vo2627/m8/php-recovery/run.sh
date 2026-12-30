#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
export PYTHONDONTWRITEBYTECODE=1
ulimit -c 0
verify() {
    python3 check.py "$1/evidence"
    python3 check.py "$1/named"
    python3 compare.py "$1"
}
sha256sum -c --quiet SHA256SUMS
if [[ ${1:-check} == check ]]; then verify .; exit; fi
[[ "$1" == measure ]]
work=$(mktemp -d "${TMPDIR:-/var/tmp}/php-recovery.XXXXXXXX")
trap 'rm -rf -- "$work"' EXIT
php82=${PHP82:-/usr/bin/php}
php85=${PHP85:-/app/.toolchains/php-8.5.10-ffi/bin/php}
python3 ../php_package.py "${ARCHIVES:-../native/packages}" "$work"
python3 stage.py "$work/other"
mkdir "$work"/{evidence,named,isolate,observer}
for route in ordinary reviewed; do
    package=$work/${route}1
    "$php85" "$work/other/run.php" "$route" "$package" "$work/validate" "$php82"
    rm -r "$work/validate/$route"
    for php in "$php82" "$php85"; do
        version=$("$php" -r 'echo PHP_VERSION;')
        opts=()
        "$php" -r 'exit(extension_loaded("ffi")?0:1);' || opts=(-d extension=ffi)
        cli=(timeout 60 "$php" "${opts[@]}" -d ffi.enable=true)
        if [[ $route == ordinary ]]; then
            "${cli[@]}" probe.php "$package" copies,views empty > "$work/observer/$version.json"
        fi
        for order in copies,views views,copies; do
            key=$route-$version-$order
            for caller in original named; do
                folder=.; dest=evidence
                if [[ $caller == named ]];then folder=$work/other; dest=named; fi
                "${cli[@]}" "$folder/control.php" "$package" "$order" > "$work/isolate/$key-$caller.json"
                for n in 1 2 3; do
                    "${cli[@]}" "$folder/probe.php" "$package" "$order" > "$work/$dest/$key-$n.json"
                done
            done
        done
    done
done
verify "$work"
