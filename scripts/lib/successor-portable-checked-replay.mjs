/** @file Compare independent, source-free stock installs with the recorded first-attempt clients. */
import assert from "node:assert/strict";
import {runCleanStockApplication} from "./stock-clean-exec.mjs";
import {readFile} from "node:fs/promises";
import {isAbsolute,join} from "node:path";
import {fileURLToPath} from "node:url";
import {checkNamedPortableTrace,checkPortableResolver} from "./successor-portable-checked-resolution.mjs";
import {checkRecursiveTrace} from "./candidate-portable-recursive-replay.mjs";
import {finLanguages} from "./candidate-language-fin.mjs";
import {aliasControlHashes,checkAliasTrace} from "./candidate-portable-alias-controls.mjs";

/**
 * Compare every portable observation except independently built interpreter and binary identities,
 * and the version of the local package manager. Both installations must still select identical bytes.
 *
 * @param profile - Host of the two executions.
 * @param hosted - Previously authenticated result from the producer.
 * @param local - Fresh local install of the exact release and downstream caller.
 */
export function comparePortableInstalls(profile,hosted,local)
{
	const stable=trace=>{
		const v=structuredClone(trace);
		if(profile==="rust")
		{
			assert.deepEqual(Object.keys(v.executables).sort(),["bounds","consumer"]);
			for(const x of Object.values(v.executables))assert.match(x,/^[0-9a-f]{64}$/u);
			assert.notEqual(v.executables.consumer,v.executables.bounds);delete v.executables;
		}
		else
		{
			assert.match(v.interpreter,/^[0-9a-f]{64}$/u);delete v.interpreter;
			if(profile==="python")delete v.resolution.pip;
			else
			{assert.equal(profile,"ruby");delete v.resolution.toolVersion;}
		}
		return v;
	};
	assert.deepEqual(stable(local),stable(hosted));
}

/**
 * The optional scripting wrapper supplies a compatible Linux userspace, not caller code or expected results.
 * Rust runs natively. No GitHub credentials are forwarded to either environment.
 *
 * @param options - Original ZIP root, validated route facts, author review and immutable product checkout.
 */
export async function reinstallPortableCheckedRoute(options)
{
	const {cwd,root,suite,reviewFile,row}=options,alias=suite==="recursive-alias",recursive=alias||suite==="recursive";
	const {packages}=JSON.parse(await readFile(join(root,"handoff/package-set-receipt.json")));
	const vendor=JSON.parse(await readFile(join(root,"vendor/dependencies.json"))),local={};
	const env=Object.fromEntries(["PATH","TMPDIR","LEAN_BRIDGE_COLLECTION_PYTHONS","LEAN_BRIDGE_RUBY","LEAN_BRIDGE_GEM","LEAN_BRIDGE_RUSTC","LEAN_BRIDGE_CARGO"].filter(k=>process.env[k]).map(k=>[k,process.env[k]]));
	const wrapper=JSON.parse(process.env.LEAN_BRIDGE_SCRIPTING_RUNNER_JSON??"[]");assert.ok(Array.isArray(wrapper)&&wrapper.every(v=>typeof v==="string"));
	if(wrapper.length)assert.ok(isAbsolute(wrapper[0]));
	const script=fileURLToPath(new URL("../reinstall-portable-checked-host.mjs",import.meta.url));
	for(const [profile,{target}] of Object.entries(finLanguages))
	{
		const pkg=packages.find(p=>p.target===target),[exe,...args]=[...profile==="rust"?[]:wrapper,process.execPath,script,cwd,root,suite,profile,...recursive?[]:[reviewFile]];
		const result=JSON.parse(runCleanStockApplication(exe,args,{cwd,env,timeout: 300_000,maxBuffer: 4<<20}));
		const each=profile==="python"?result:[result],original=recursive?row.rows[profile].runs:profile==="python"?row.runs.python:[row.runs[profile]];assert.equal(each.length,original.length);
		for(const [i,trace] of each.entries())
		{
			const peer=original[i],facts=recursive?row.rows[profile]:row.packages[profile];if(profile!=="ruby")assert.equal(trace.inner,facts.inner);
			const inputs={suite,profile,trace,pkg,client: facts.source??peer.source,bounds: alias?aliasControlHashes[profile]:facts.bounds??peer.bounds,vendor,version: peer.version,requires: recursive?peer.requires:facts.requires};
			if(recursive)
			{
				if(alias)checkAliasTrace(profile,trace,facts,inputs.bounds);else checkRecursiveTrace(profile,trace,facts);
				checkPortableResolver("structured-api",inputs);
			}
			else checkNamedPortableTrace(inputs);
			if(!alias)comparePortableInstalls(profile,peer,trace);
		}
		local[profile]=result;
	}
	return local;
}
