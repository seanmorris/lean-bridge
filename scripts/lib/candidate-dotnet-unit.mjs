/** @file Check observed .NET Unit callback arguments and all actually loaded native assets. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {unitImage,unitRoutes} from "./candidate-jvm-unit.mjs";

export const dotnetUnitOutcome="dotnet: Unit x5; same exception; null callback rejected; recovered";
/**
 * Check the complete ordered output of both executions of one relocated installation.
 *
 * @param stdout - Raw stdout from the isolated runtime.
 * @param files - Native asset digests authenticated by the inner package receipt.
 */
export function checkDotnetUnitLog(stdout,files)
{
	const native=Object.keys(files).sort(),lines=stdout.trimEnd().split("\n");
	assert.equal(native.length,4);assert.ok(native.every(x=>/^runtimes\/linux-x64\/native\/lib[a-z0-9_]+\.so$/u.test(x)));
	const names=native.map(x=>x.split("/").at(-1));assert.ok(names.includes("libcallables.so") && names.includes("libleanshared.so") && names.includes("liblean_bridge_native.so") && names.some(x=>/^libcomponent_[a-f0-9]+\.so$/u.test(x)));
	assert.equal(lines.shift(),"glibc 2.43");assert.equal(lines.shift(),"x86_64");
	for(const stage of ["first","moved"])
	{
		assert.equal(lines.shift(),stage);assert.equal(lines.shift(),dotnetUnitOutcome);
		for(const path of native)
		{assert.match(files[path],/^[a-f0-9]{64}$/u);assert.equal(lines.shift(),files[path]+"  "+path);}
	}
	assert.deepEqual(lines,[]);
	return {libc: "glibc 2.43",architecture: "x86_64",runs: ["first","moved"].map(stage=>({stage,observed: 5,sameException: true,nullRejected: true,recovered: true}))};
}

/**
 * Join the new argument observation to the authenticated NuGet base without double counting relocations.
 *
 * @param exact - Previously accepted cells.
 * @param ledger - Candidate and immutable receipt pins.
 * @param read - Canonical compact record reader.
 */
export function addDotnetUnitCells(exact,ledger,read)
{
	const pin=ledger.dotnetUnitCallback;if(!pin) return 0;
	const name="dotnet-unit-callback",raw=read(name),r=JSON.parse(raw),b=read("nuget-corpus"),base=JSON.parse(b),hash=s=>assert.match(s,/^[a-f0-9]{64}$/u);
	assert.equal(raw.toString(),canonicalJson(r));assert.equal(sha256(raw),pin.sha256);assert.ok(Number.isSafeInteger(pin.voComment) && pin.voComment>0);
	assert.equal(sha256(b),ledger.nugetCorpus.sha256);assert.equal(base.scope,"direct-nuget-corpus");assert.deepEqual(base.failures,[]);
	assert.deepEqual([r.candidate,ledger.candidate,base.candidate,r.schemaVersion,r.scope],[corpusCandidate,corpusCandidate,corpusCandidate,1,"installed-dotnet-unit-callback-parameter"]);
	assert.deepEqual([r.parent,r.upload,"sha256:"+r.zip,r.distribution,r.image],[sha256(b),base.hosted.artifact.id,base.hosted.artifact.apiDigest,unitImage,"sha256:febc1a2eec1fdaad5db7e542ce1fefaee9656b6e3a177f0c703d616e77b86a62"]);
	assert.deepEqual(r.caller,{"UnitCaller.cs": "aea30ce02cafe639990f27f486b47591940f680e7ae14ec1c6f494b04639eadb","UnitCaller.csproj": "46330fa4335c985e1e2b025c749c86d0b1bac98546da57c27233aeae88f18991","run-dotnet.sh": "6e81e8613831783653c5fe0635ecab7331f58509e8348cdb928e3f77e3f5ee12"});
	assert.deepEqual(r.routes.map(x=>x.route),unitRoutes);assert.deepEqual(base.results.callables.map(x=>x.path),unitRoutes);hash(r.tools.host);
	const ids=[];
	for(const [i,row] of r.routes.entries())
	{
		const old=base.results.callables[i];assert.deepEqual([row.archive,row.receipt,row.model,row.binding,row.runtime,row.inner,row.assembly,r.tools.sdk,r.tools.fxr],[old.archive.sha256,old.receipt,old.model,old.bindingIr,old.runtime,old.facts.inner,old.facts.assembly,old.facts.sdk,old.facts.fxr]);hash(row.compiled);
		assert.deepEqual(row.contract,{shape: "unit",position: "callback-parameter",callback: "bridge:Callback931987aafb5308e9a820",exports: ["lean:Callables.callUnit","lean:Callables.twiceUnit"]});
		const assets=Object.keys(row.files).sort().map(k=>row.files[k]+"  "+k);
		const stdout=["glibc 2.43","x86_64","first",dotnetUnitOutcome,...assets,"moved",dotnetUnitOutcome,...assets].join("\n");
		assert.equal(sha256(stdout),row.stdout);assert.deepEqual(checkDotnetUnitLog(stdout,row.files),row.observation);
		ids.push("dotnet/unit/"+row.route+"/callback-parameter");
	}
	assert.notEqual(r.routes[0].archive,r.routes[1].archive);assert.ok(ids.every(id=>!exact.has(id)));
	for(const id of ids) exact.set(id,{evidence: name,voComment: pin.voComment});return ids.length;
}
