/** @file Verify Composer signatures with stock package tools. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import test from "node:test";
import {composerSignatureHistory} from "../scripts/lib/repaired-composer-signature-builds.mjs";
import {checkStockComposerSignatureInstalls,readStockComposerSignatureControl,stockComposerSignatureControls} from "../scripts/lib/repaired-composer-signature-inventory.mjs";
for(const suite of Object.keys(stockComposerSignatureControls))test(suite+" must independently resolve the original ZIP and run all four PHP caller/mode pairs on both routes",async()=>{
	const h=await composerSignatureHistory(),raw=await readFile(new URL("../docs/evidence/package-repair-f3376a0/composer-"+suite+"-install-control.json",import.meta.url));
	const {installs}=readStockComposerSignatureControl(suite,h,raw);
	assert.throws(()=>readStockComposerSignatureControl(suite,h,Buffer.concat([raw,Buffer.from(" ")])));
	for(const edit of [
		v=>v.reverse(),v=>v[1].archive=v[0].archive,v=>v[1].observations.pop()
		, v=>v[1].observations[0].sources.strict=v[1].observations[0].sources.weak
		, v=>delete v[0].observations[0].calls.resolved["brick/math"]
		, v=>v[0].observations[1].calls.direct["example/other"]="1.0.0"
		, v=>v[0].observations[1].calls.observations.relocated.weak.component="0".repeat(64)
		, v=>v[0].observations[0].calls.observations.installed.strict.stdout="not the original application"]){
		const bad=structuredClone(installs);edit(bad);assert.throws(()=>checkStockComposerSignatureInstalls(suite,h,bad));
		}
});
