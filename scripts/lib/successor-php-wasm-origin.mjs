/** @file Select one of six original PHP-Wasm uploads from the immutable combined job. */
import assert from "node:assert/strict";
import {stripVTControlCharacters} from "node:util";
import {installedSuiteLanes,phpWasmFieldOrigin} from "./candidate-installed-origin.mjs";

const names=["callables","compounds","structured-callables","collections","aliases","variants"].map(n=>"php-wasm-"+n);
/**
 * Require every sibling upload to exist before accepting even a single suite.
 *
 * @param suite - Exact artifact suite.
 * @param run - First-attempt run ID.
 * @param job - Original job ID.
 */
export function successorPhpWasmOrigin(suite,run,job)
{
	assert.ok(names.includes(suite)&&[run,job].every(n=>Number.isSafeInteger(n)&&n>0));
	return {...installedSuiteLanes.phpWasm
		, artifactProduct: "c601940973e36c37c08b118f29538180f435b2ae"
		, verifier: "3ffa96f94561cf165fcfe9cfdeae668cac97d302"
		, run,job,only: suite,tag: "unified-php-wasm-corpus"
		, title: "Installed successor PHP-Wasm in Node and Chromium"
		, scope: "successor-installed-php-wasm-corpus",requireSuccess: true
		, expectedUploads: names
		, verifierInputs: suite==="php-wasm-collections"?phpWasmFieldOrigin.verifierInputs:[]
	};
}

/**
 * Read the tool versions and two-pass markers from the caller execution step,
 * not the SDK installer, echoed shell commands or subsequent artifact steps.
 *
 * @param events - Timestamp-stripped original job log.
 */
export function successorPhpWasmBuildEvents(events)
{
	const command='node ../verifier/scripts/run-candidate-c-family-corpus.mjs . "$GITHUB_WORKSPACE/php-wasm-corpus" php-wasm "${selection[@]}"';
	const hits=events.map((e,i)=>stripVTControlCharacters(e)===command?i:-1).filter(i=>i>=0);assert.equal(hits.length,1);
	const group=events.slice(0,hits[0]).findLast(e=>e.startsWith("##[group]")||e==="##[endgroup]");
	assert.equal(group,"##[group]Run set -euo pipefail");
	const rest=events.slice(hits[0]+1),start=rest.indexOf("##[endgroup]");
	assert.ok(start>=0&&!rest.slice(0,start).some(e=>e.startsWith("##[group]")));
	const output=rest.slice(start+1),end=output.findIndex(e=>e.startsWith("##[group]Run "));
	assert.ok(end>0);assert.equal(output[end],"##[group]Run actions/upload-artifact@v7");
	return output.slice(0,end);
}
