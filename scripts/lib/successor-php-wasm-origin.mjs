/** @file Select one of six original PHP-Wasm uploads from the immutable combined job. */
import assert from "node:assert/strict";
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
