#!/usr/bin/env bash
set -euo pipefail
if [[ ${2:-} != --limited ]]; then
    cpus=$(python3 -c 'import os; print(",".join(map(str,sorted(os.sched_getaffinity(0))[:2])))')
    exec nice -n 15 taskset -c "$cpus" bash "$0" "${1:-}" --limited
fi
cd "$(dirname "$0")"
export PYTHONDONTWRITEBYTECODE=1
: "${PHP:?PHP 8.5.10}" "${PHP_OTHER:?PHP 8.2.36}" "${PHP_WASM:?php-wasm 0.1.0}"
guide=${1:-../../../docs/concepts/ownership.md}
out=$(mktemp -d /var/tmp/vo2651-php.XXXXXXXX)
trap 'rm -rf -- "$out"' EXIT
bash php/run.sh check --limited
bash php-wasm/run.sh check --limited
mkdir "$out/native"
python3 php_package.py "${NATIVE_PACKAGES:-$PWD/native/packages}" "$out/native"
archives=${ARCHIVES:-$PWD/php-wasm/packages}
python3 - "$guide" > "$out/guide.php" <<'PY'
from pathlib import Path
import sys
example = Path(sys.argv[1]).read_text().split("## PHP View sessions\n")[1].split("```php\n")[1].split("```")[0]
print('<?php require $argv[1]; $directory=$argv[2];')
print(example)
PY
for r in ordinary reviewed; do
    mkdir -p "$out/php/$r" "$out/wasm/$r"
    cp php/ffi/{Vo,measure}.php "$out/php/$r/"
    for version in PHP PHP_OTHER; do
        opts=()
        if ! "${!version}" -r 'exit(extension_loaded("ffi")?0:1);'; then opts=(-d extension=ffi); fi
        php=("${!version}" "${opts[@]}" -d ffi.enable=true)
        [[ $("${php[@]}" "$out/guide.php" "$out/php/$r/Vo.php" "$out/native/${r}1") == 17 ]]
        for order in copies,views views,copies; do
            "${php[@]}" "$out/php/$r/measure.php" "$out/native/${r}1" "$order" > "$out/php/$r/$version-$order.json"
        done
    done
    diff -qr "$archives/${r}1" "$archives/${r}2"
    python3 php-wasm/install.py "$r" "$archives/${r}1" "$archives/runtime.tgz" "$out/sdk-$r" >/dev/null
    for mode in startup dl; do
        node php-wasm/measure.mjs "$out/sdk-$r/package" "$mode" "$out/wasm/$r/$mode.json"
        node php-wasm/measure.mjs "$out/sdk-$r/package" "$mode" - "$guide"
    done
done
python3 access.py --php "$out/php" --wasm "$out/wasm"
echo "The PHP example returned 17 in all eight runs"
