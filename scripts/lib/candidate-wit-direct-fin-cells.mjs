/** @file Only the two Fin positions on each author route are credited to the installed Wasmtime host. */
import assert from "node:assert/strict";
import {addDirectFinHostCells} from "./candidate-direct-fin-host-cells.mjs";
import {witFinBoundary,witFinSources,witFinTrees} from "./candidate-wit-direct-fin.mjs";
import {compareWitFinLibraries,witDirectFinTrial,witDirectVerifier} from "./candidate-wit-direct-fin-replay.mjs";
const host="wit-wasi",hex=h=>assert.match(h,/^[a-f0-9]{64}$/u);
function check(release,packages,tools)
{
	assert.deepEqual(Object.keys(packages).sort(),["c","wit"]);const {c,wit}=packages;
	assert.equal(c.runtime,wit.runtime);compareWitFinLibraries(c.libraries,wit.libraries);
	assert.equal(tools.wasmtime,wit.libraries["lib/libwasmtime.so"].sha256);hex(tools.wasm);assert.match(tools.wasmVersion,/^wasm-tools 1\.245\.1\b/u);
	assert.deepEqual(Object.keys(release.archives).sort(),["c",host]);
	for(const target of ["c",host]){
		const entries=release.archives[target];assert.equal(entries.length,1);const [a]=entries;assert.equal(a.path,"archives/nativefin-1.0.0-"+target+".tar.gz");hex(a.sha256);assert.ok(Number.isSafeInteger(a.bytes)&&a.bytes>0);
	}
	assert.equal(wit.archive,release.archives[host][0].sha256);
	for(const h of [c.header,c.manifest,c.fileSet,c.runtime,wit.component,wit.api,wit.manifest,wit.fileSet])hex(h);
	return wit.archive;
}
export const addWitDirectFinCells=(exact,ledger,read)=>addDirectFinHostCells(exact,ledger,read,{pin:"witDirectFin",name:"wit-direct-fin",profile:host,maxMiB:256,verifier:witDirectVerifier,sources:witFinSources,trees:witFinTrees,bounds:{[host]:witFinBoundary},check,trial:witDirectFinTrial});
