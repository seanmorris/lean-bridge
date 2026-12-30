#!/usr/bin/env bash
# No online dependencies during installation. Source rebuilds use the host compiler.
set -euo pipefail
cd "$(dirname "$0")"
here=$PWD
parent=$(realpath ..)
repo=$(realpath ../../../../..)
if [[ ! -f "$repo/site-smgen/l4yaml/scenarios.mjs" && -d "$parent/inputs" ]];then
    export YAML_BRIDGE_INPUTS=$parent/inputs
fi
ulimit -c 0
sha256sum -c --quiet SHA256SUMS
mode=${1:-check}
archives=${PACKAGES:-$here/packages}
node ../followup/check.mjs
node verify.mjs evidence | cmp - summary.json
node report.mjs | cmp - report.html
if [[ -d $archives ]];then node receipts.mjs evidence "$archives"; else node receipts.mjs evidence; fi
if [[ $mode == check ]];then exit;fi
case $mode in
    node|browser|python|install|native|build) ;;
    *) echo "Use check, node, browser, python, install, native or build" >&2;exit 2;;
esac
if [[ -n ${OUT:-} ]];then
    mkdir "$OUT"
    work=$(realpath "$OUT")
else
    work=$(mktemp -d "${TMPDIR:-/var/tmp}/writer-replay.XXXXXXXX")
    trap 'rm -rf -- "$work"' EXIT
fi
if [[ $mode == build || $mode == native ]];then
    upstream=$(realpath "${UPSTREAM:?local L4YAML repository containing 9415063}")
    node ../stage.mjs "$upstream" "$work/native"
    cmp ../evidence/staging/native.json "$work/native.json"
    (cd "$work/native";lake build YamlViews Pilot)
    node --input-type=module -e 'import {streamInputs} from "./samples.mjs";console.log(JSON.stringify(streamInputs))' > "$work/streams.json"
    stream(){
        (cd "$1";lake env lean --run "$here/Streams.lean" "$work/streams.json") > "$work/$2.jsonl"
        cmp "$work/$2.jsonl" "evidence/$2.jsonl"
    }
    stream "$work/native" base-streams
    cp -r review "$work/review"
    lake -d "$work/review" run verify "$work/native" "$here" original
    mkdir "$work/check"
    bash ../followup/replay.sh "$work/native" "$upstream" "$work/check"
    stream "$work/check/port" streams
    bash review-patch.sh "$upstream" "$work"
    cmp "$work/l4yaml-keep-breaks.patch" l4yaml-keep-breaks.patch
    cmp "$work/axioms.txt" evidence/axioms.txt
    lake -d "$work/review" run verify "$work/check/port" "$here" patched
    node ../stage.mjs "$upstream" "$work/stream" web stream
    cp "$work/stream/Yaml.lean" "$work/check/port/Yaml.lean"
    (cd "$work/check/port"; lake build YamlViews)
    stream "$work/check/port" fixed-streams
    node ../native.mjs "$work/check/port" "$work/corrected" direct
    cmp "$work/corrected/direct.json" ../followup/fixed/direct.json
    if [[ $mode == native ]]; then exit;fi
    (
        cd "$repo"
        source "$parent/host.sh"
        mkdir "$work/runtime"
        cp "$LEAN_BRIDGE_RUNTIME_ROOT"/main.{wasm,mjs} "$work/runtime/"
        for path in cmake source;do ln -s "$LEAN_BRIDGE_JS_TARGET_RUNTIME/$path" "$work/runtime/$path";done
        export LEAN_BRIDGE_RUNTIME_ROOT=$work/runtime
        for name in web stream views reviewed indexed base-indexed python base-python;do
            kind=${name#base-}
            variant=writer
            route=ordinary
            if [[ $name == base-* ]];then variant=base;fi
            if [[ $name == reviewed ]];then kind=views;route=reviewed;fi
            if [[ $name != stream ]];then
                node "$parent/stage.mjs" "$upstream" "$work/$name" "$kind" "$variant"
            fi
            cmp "$here/evidence/source/$name.json" "$work/$name.json"
            if [[ $kind == python ]];then
                node scripts/lean-bridge.mjs build --project "$work/$name" --target pypi --output "$work/pkg-$name"
            else
                opts=()
                if [[ $kind == indexed ]];then opts=(--import "$here/long-proof.mjs");fi
                node "${opts[@]}" "$parent/build.mjs" "$work/$name" "$work/pkg-$name" "$route"
            fi
            node "$here/collect.mjs" "$work" "$name"
            if [[ $kind == python ]];then rm -r "$work/pkg-$name";fi
        done
    )
    archives=$work/archives
    node receipts.mjs evidence "$archives"
fi
# Validate the archives before installing any of them.
node receipts.mjs evidence "$archives"
dest=$work/clients
mkdir "$dest"
run(){
    local name=$1 kind=$2
    shift 2
    node clients.mjs "$dest/$name" "$kind" "$@"
    cmp "$dest/$name-node.json" "evidence/$name-node.json"
    if [[ $kind != python && ( $mode == browser || $mode == build ) ]];then
        node browser.mjs "$dest/$name" "$kind"
    fi
    if [[ $kind != python ]];then
        rm -r "$dest/$name" "$dest/$name.cache"
    fi
}
if [[ $mode != node && $mode != browser ]];then
    for name in python base-python;do run "$name" python "$archives/$name";done
fi
if [[ $mode != python ]];then
    control=${CONTROLS:-$parent/packages}
    node receipts.mjs evidence "$archives" "$control"
    run control typed "$control/web" "$control/ordinary"
    run writeronly typed "$archives/web" "$archives/views"
    run ordinary typed "$archives/stream" "$archives/views"
    run reviewed typed "$archives/stream" "$archives/reviewed"
    for name in indexed base-indexed;do run "$name" indexed "$archives/$name";done
fi
echo "Installed results matched the verified records."
