/** @file Credit six CLR fields only after both original installations, builds and runtime-only launches agree. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {nativeAliasReviewedIr} from "../../tests/helpers/native-alias-fixture.mjs";
import {cVariantReviewedIr} from "../../tests/helpers/c-variant-fixture.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {clrPacketMembers,nugetPacketPins} from "./candidate-nuget-packet-fields.mjs";
import {clrPacketIds,clrPacketOrigin,clrPacketVerifier,passes,routes,suites} from "./candidate-nuget-packet-replay.mjs";
const hex=v=>assert.match(v,/^[0-9a-f]{64}$/u),matching=(o,w)=>assert.deepEqual(Object.keys(o).sort(),[...w].sort());
/**
 * Validate the installed evidence for C# Packet fields.
 *
 * @param r - Recorded package and application evidence for C# Packet fields.
 */
export function nugetPacketKeys(r)
{
	assert.deepEqual([r.schemaVersion,r.candidate,r.verifier,r.scope],[1,corpusCandidate,clrPacketVerifier,"installed-nuget-packet-members"]);hex(r.log);
	assert.deepEqual([r.hosted.run,r.hosted.job,r.hosted.attempt],[clrPacketIds.run,clrPacketIds.job,1]);
	matching(r.hosted.uploads,Object.keys(clrPacketOrigin.uploads));assert.equal(new Set(Object.values(r.hosted.uploads).map(a=>a.id)).size,6);
	for(const [k,a] of Object.entries(r.hosted.uploads))
	{
		assert.ok(Number.isSafeInteger(a.id)&&a.id>0&&Number.isSafeInteger(a.bytes)&&a.bytes>0&&a.bytes<=clrPacketOrigin.uploads[k][1]*2**20);assert.match(a.digest,/^sha256:[0-9a-f]{64}$/u);
	}
	matching(r.suites,suites);const keys=[];for(const s of suites)
	{
		const b=r.suites[s],alias=s==="aliases",prefix=alias?"alias":"variant",ns=alias?"Aliases":"Variants",pins=nugetPacketPins[s];
		const fx="tests/fixtures/"+prefix+"-consumers/",paths=["tests/dotnet-"+s+".test.mjs",fx+"dotnet.cs",fx+"dotnet-invalid.json"];
		assert.deepEqual(paths.map(p=>b.sources[p]),pins);const bytes=n=>readFileSync(new URL("../../"+fx+n,import.meta.url));
		const caller=bytes("dotnet.cs"),invalid=bytes("dotnet-invalid.json");assert.equal(sha256(caller),pins[1]);assert.equal(sha256(invalid),pins[2]);
		const fields=clrPacketMembers(s,(alias?nativeAliasReviewedIr:cVariantReviewedIr)(),caller.toString());
		assert.deepEqual(b.rows.map(q=>q.path),routes);assert.equal(b.comparison,sha256(canonicalJson({candidate: r.candidate,verifier: r.verifier,results: {[s]: b.rows},failures: []})));
		matching(b.originals,passes);const [one,two]=b.rows;for(const k of ["sourceTree","receipt","model"])assert.notEqual(one[k],two[k]);assert.notEqual(one.archive.sha256,two.archive.sha256);
		for(const q of b.rows)
		{
			const f=q.facts;assert.deepEqual(f.packet.fields,fields);assert.deepEqual([f.caller,f.checks,f.sdk,f.runtime],[pins[1],alias?3876:209519,"8.0.424","8.0.30"]);
			assert.deepEqual(f.negatives,JSON.parse(invalid).map(({name,statement,code})=>({name,codes: [code],sourceSha256: sha256("using LeanBridge."+ns+"; static class Invalid { static void Test() { "+statement+" } }")})));
			assert.equal(q.archive.path,"archives/Lean."+ns+".1.0.0.nupkg");assert.ok(Number.isSafeInteger(q.archive.bytes)&&q.archive.bytes>0);
			for(const v of [q.archive.sha256,q.bindingIr,q.runtime,q.sourceTree,q.receipt,q.model,f.inner,f.assembly,f.compiler,f.packet.publicApi,f.packet.runtimeHost])hex(v);
			assert.ok(Object.keys(f.packet.native).length>=3);for(const [n,d] of Object.entries(f.packet.native))
			{assert.match(n,/^runtimes\/linux-x64\/native\/.+\.so$/u);hex(d.sha256);assert.ok(d.bytes>0);}
			const expected=Array(2).fill({code: 0,stderr: "",stdout: prefix+"-dotnet-ok:"+f.checks+"\n"});
			assert.deepEqual(f.packet.launches,expected);assert.deepEqual(f.packet.sdkList,{code: 0,stdout: "",stderr: ""});
			for(const p of passes)
			{const o=b.originals[p];hex(o.tap);hex(o.report);matching(o.launches,routes);const t=o.launches[q.path];hex(t.application);
				assert.deepEqual([t.route,t.receipt,t.runtime,t.sdkList,t.launches],[q.path,q.receipt,f.packet.runtimeHost,f.packet.sdkList,expected]);}
			for(const v of fields)keys.push(["dotnet",v.shape,q.path,v.position].join("/"));
		}
	}
	assert.equal(keys.length,6);assert.equal(new Set(keys).size,6);return keys;
}
/**
 * Register verified positions for C# Packet fields.
 *
 * @param exact - Map from qualified matrix positions to their evidence.
 * @param ledger - Candidate ledger with the accepted receipt and upload identities.
 * @param read - Read the original receipt bytes by name.
 */
export function addNugetPacketFields(exact,ledger,read)
{
	const pin=ledger.nugetPacketFields;if(!pin)return 0;const evidence="nuget-packet-fields",b=read(evidence),r=JSON.parse(b);
	assert.equal(b.toString(),canonicalJson(r));assert.equal(sha256(b),"6ea07a6e48b75ab80e39b90e9d882163517e56824548d73a2e66fd20dd40702a");assert.equal(sha256(b),pin.sha256);
	assert.deepEqual(pin.hosted,r.hosted);assert.equal(pin.log,r.log);assert.deepEqual(pin.comparison,Object.fromEntries(suites.map(s=>[s,r.suites[s].comparison])));
	assert.ok(Number.isSafeInteger(pin.voComment)&&pin.voComment>0);const keys=nugetPacketKeys(r);
	for(const k of keys)assert.ok(!exact.has(k),k);for(const k of keys)exact.set(k,{evidence,voComment: pin.voComment});return keys.length;
}
