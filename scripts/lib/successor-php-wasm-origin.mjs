/** @file Select one of six original PHP-Wasm uploads from the immutable combined job. */
import assert from "node:assert/strict";
import {stripVTControlCharacters} from "node:util";
import {installedSuiteLanes,phpWasmFieldOrigin} from "./candidate-installed-origin.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
import {phpWasmInputPins} from "./repaired-php-wasm-inputs.mjs";

const names=["callables","compounds","structured-callables","collections","aliases","variants"].map(n=>"php-wasm-"+n);
export const repairedPhpWasmJob=[48979317933,150648045627];
/**
 * Select a combined release's run and job, or leave the frozen invocation unchanged.
 *
 * @param args - Arguments following the name of a hosted archive replay command.
 */
export function phpWasmReplayArgs(args)
{
	const repair=args[0]==="--repair",unified=repair||args[0]==="--successor";
	if(!unified)return {args,unified,repair};
	assert.ok(args.length>=4&&args.slice(1,3).every(n=>/^[1-9]\d*$/u.test(n)&&Number.isSafeInteger(Number(n))));
	return {args: args.slice(3),unified,repair,run: Number(args[1]),job: Number(args[2])};
}
/**
 * Require every sibling upload to exist before accepting even a single suite.
 *
 * @param suite - Exact artifact suite.
 * @param run - First-attempt run ID.
 * @param job - Original job ID.
 * @param repair - Select the distinct verifier and candidate of the repaired package release.
 */
export function successorPhpWasmOrigin(suite,run,job,repair=false)
{
	assert.ok(names.includes(suite)&&[run,job].every(n=>Number.isSafeInteger(n)&&n>0));
	if(repair)assert.deepEqual([run,job],repairedPhpWasmJob,"Wrong original repaired PHP-Wasm run/job");
	return {...installedSuiteLanes.phpWasm
		, artifactProduct: repair?workshopPackageProduct:"c601940973e36c37c08b118f29538180f435b2ae"
		, verifier: repair?"e1d623b848b4d751477f9cd3daab8c31d723ac12":"3ffa96f94561cf165fcfe9cfdeae668cac97d302"
		, run,job,only: suite
		, tag: repair?"repaired-php-wasm-corpus":"unified-php-wasm-corpus"
		, title: repair?"Install repaired wasm32 PHP packages in Node and Chromium":"Installed successor PHP-Wasm in Node and Chromium"
		, scope: (repair?"repaired":"successor")+"-installed-php-wasm-corpus"
		, requireSuccess: true
		, ...repair?{requiredEvents: names.map(n=>n+" repaired inputs "+phpWasmInputPins[n.slice(9)])}:{}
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
