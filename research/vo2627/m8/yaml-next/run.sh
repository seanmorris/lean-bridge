#!/usr/bin/env bash
# Work in fresh directories. The upstream checkout and the public demo remain read-only.
set -euo pipefail
cd "$(dirname "$0")"
here=$PWD
repo=$(realpath ../../../..)
# A research-only mirror can supply the exact demo files inside this directory.
if [[ ! -f "$repo/site-smgen/l4yaml/scenarios.mjs" && -d "$here/inputs" ]]; then
    export YAML_BRIDGE_INPUTS="$here/inputs"
fi
ulimit -c 0
mode=${1:-check}
packages=${PACKAGES:-$here/packages}
sha256sum -c --quiet SHA256SUMS
node verify.mjs evidence evidence/{pinned,ordinary,reviewed}-node.json
node followup/check.mjs
python3 report.py "$packages" | cmp - times.md
if [[ $mode == check ]]; then echo 'Saved YAML evidence matches. Upgrade on hold.'; exit; fi
case "$mode" in install|browser|native|writer|build) ;; *) echo "Unknown operation" >&2; exit 2;; esac
if [[ $mode == build ]]; then
    out=${OUT:?use an unused absolute path for the new builds}
    [[ $out = /* ]]
    mkdir "$out"
else
    out=$(mktemp -d "${TMPDIR:-/var/tmp}/l4yaml-review.XXXXXXXX")
    trap 'rm -rf -- "$out"' EXIT
fi
if [[ $mode == native || $mode == writer || $mode == build ]]; then
    checkout=$(realpath "${UPSTREAM:?local NASA JPL L4YAML Git checkout containing 9415063}")
    node stage.mjs "$checkout" "$out/native"
    cmp evidence/staging/native.json "$out/native.json"
    (cd "$out/native"; lake build YamlViews Pilot)
    node native.mjs "$out/native" "$out/observed"
    for f in direct scanners keys indexed; do cmp "evidence/$f.json" "$out/observed/$f.json"; done
    node verify.mjs "$out/observed" evidence/{pinned,ordinary,reviewed}-node.json
    if (cd "$out/native"; lake env lean --run "$here/Repro.lean") > "$out/repro" 2>&1; then
        echo "Upstream behavior changed. Review before updating evidence." >&2
        exit 1
    fi
    for reader in ordinary indexed; do grep -Fx "$reader lost a line feed" "$out/repro"; done
    if [[ $mode == native ]]; then exit; fi
    if [[ $mode == writer ]]; then bash followup/replay.sh "$out/native" "$checkout" "$out"; exit; fi
    # Requires the full repository and local build prerequisites from host.sh.
    (
        cd "$repo"
        source "$here/host.sh"
        for part in web views reviewed; do
            kind=$part
            route=ordinary
            if [[ $part == reviewed ]]; then kind=views; route=reviewed; fi
            node "$here/stage.mjs" "$checkout" "$out/src-$part" "$kind"
            cmp "$here/evidence/staging/src-$part.json" "$out/src-$part.json"
            (
                if [[ $part == web ]]; then
                    mkdir "$out/runtime"
                    cp "$LEAN_BRIDGE_RUNTIME_ROOT"/main.{wasm,mjs} "$out/runtime/"
                    for path in cmake source; do ln -s "$LEAN_BRIDGE_JS_TARGET_RUNTIME/$path" "$out/runtime/$path"; done
                    export LEAN_BRIDGE_RUNTIME_ROOT="$out/runtime"
                fi
                node "$here/build.mjs" "$out/src-$part" "$out/pkg-$part" "$route"
            )
        done
    )
fi
for name in pinned ordinary reviewed; do
    if [[ $name == pinned ]];then
        typed=$packages/typed
        views=$packages/views
    elif [[ $mode == build ]];then
        variant=$name
        if [[ $name == ordinary ]]; then variant=views; fi
        typed=$out/pkg-web/packages/npm
        views=$out/pkg-$variant/packages/npm
    else
        typed=$packages/web
        views=$packages/$name
    fi
    app=$out/$name
    node install.mjs "$app" "$typed" "$views"
    cmp "evidence/$name.json" "$app.json"
    (
        cd "$app"
        node --input-type=module <<'JS'
import {readFileSync,writeFileSync} from 'node:fs';
import {exercise} from './client.mjs';
const data=exercise(JSON.parse(readFileSync("tests.json")));
writeFileSync(process.cwd()+"-node.json",JSON.stringify(data,null,2)+"\n");
JS
        node demos/lean-yaml/views/installed.mjs
        node demos/lean-yaml/views/async-installed.mjs
    )
    cmp "evidence/$name-node.json" "$app-node.json"
    node limits.mjs "$app"
done
node verify.mjs evidence "$out"/{pinned,ordinary,reviewed}-node.json
if [[ $mode == browser || $mode == build ]]; then
    for item in pinned:1 ordinary:1 reviewed:1 reviewed:2 pinned:2 ordinary:2 ordinary:3 reviewed:3 pinned:3; do
        name=${item%:*}
        n=${item#*:}
        node browsers.mjs "$out/$name" "$name" "$out/$name-browsers-$n.json"
    done
    if [[ -n ${RESULTS:-} ]]; then mkdir "$RESULTS"; cp "$out"/*-browsers-*.json "$RESULTS/"; fi
fi
