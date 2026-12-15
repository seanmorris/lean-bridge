/** @file Exercise the same nested-record ZIP selection through all three public package names. */
import assert from "node:assert/strict";
import {runCleanStockApplication} from "./stock-clean-exec.mjs";
import {readFile} from "node:fs/promises";
import {isAbsolute,join} from "node:path";
import {fileURLToPath} from "node:url";
import {sha256} from "../../src/capsule/node.mjs";
import {nestedPortableHosts} from "./candidate-portable-nested.mjs";
import {nestedValuesOutput} from "./candidate-portable-nested-clients.mjs";
import {checkPortableResolver} from "./successor-portable-checked-resolution.mjs";
import {comparePortableInstalls} from "./successor-portable-checked-replay.mjs";
import {nestedCheckedRecordRustApiProbe} from "../../tests/helpers/nested-checked-record-rust-install.mjs";

/**
 * Compare unchanged results at both locations, and verify the resolved component and dependencies.
 * The historical control had no by-name install; it can corroborate outputs but cannot qualify a release.
 *
 * @param options - One independently authenticated route and mode, and optionally its original named runs.
 */
export async function reinstallNamedNestedHosts(options)
{
	const {cwd,root,row,control=false}=options;
	const raw=await readFile(join(root,"handoff/package-set-receipt.json"));assert.equal(sha256(raw),row.receipt);
	const {packages}=JSON.parse(raw),vendor=JSON.parse(await readFile(join(root,"vendor/dependencies.json"))),local={};
	assert.deepEqual(packages.map(p=>p.target).sort(),["cargo","pypi","rubygems"]);
	const wrapped=JSON.parse(process.env.LEAN_BRIDGE_SCRIPTING_RUNNER_JSON??"[]");assert.ok(Array.isArray(wrapped)&&wrapped.every(s=>typeof s==="string"));if(wrapped.length)assert.ok(isAbsolute(wrapped[0]));
	const script=fileURLToPath(new URL("../reinstall-portable-checked-host.mjs",import.meta.url));
	const env=Object.fromEntries(["PATH","TMPDIR","LEAN_BRIDGE_COLLECTION_PYTHONS","LEAN_BRIDGE_RUBY","LEAN_BRIDGE_GEM","LEAN_BRIDGE_RUSTC","LEAN_BRIDGE_CARGO"].filter(k=>process.env[k]).map(k=>[k,process.env[k]]));
	for(const [profile,[,target]] of Object.entries(nestedPortableHosts))
	{
		const [exe,...args]=[...profile==="rust"?[]:wrapped,process.execPath,script,cwd,root,"nested-records",profile,row.mode,row.route];
		const result=JSON.parse(runCleanStockApplication(exe,args,{cwd,env,timeout: 300000,maxBuffer: 6<<20}));
		const traces=profile==="python"?result:[result],pkg=packages.find(p=>p.target===target),facts=row.rows[profile];assert.equal(traces.length,profile==="python"?2:1);
		for(const [i,trace] of traces.entries())
		{
			const original=facts.runs[i];assert.deepEqual(trace.observations,original.observations);
			assert.deepEqual(trace.observations.map(s=>[s.relocated,s.outputs[1]]),[[false,nestedValuesOutput],[true,nestedValuesOutput]]);
			assert.equal(trace.archive,facts.archive);if(profile!=="ruby")assert.equal(trace.inner,facts.inner);
			if(profile==="rust")assert.deepEqual(trace.probes,{api: facts.api,source: sha256(nestedCheckedRecordRustApiProbe),code: row.mode==="full"?0:101,diagnostic: row.mode==="full"?null:"E0432"});
			checkPortableResolver("nestedcheckedrecords",{profile,trace,pkg,client: original.source,bounds: original.bounds,vendor,version: original.version,requires: original.requires});
			if(!control)comparePortableInstalls(profile,profile==="rust"?original.named:original,trace);
		}
		local[profile]=traces;
	}
	return local;
}
