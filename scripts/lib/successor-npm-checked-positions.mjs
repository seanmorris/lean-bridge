/** @file Qualify only the checked callback directions witnessed by the installed programs and shipped Lean contract. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {npmContractProfiles} from "./candidate-npm-contracts.mjs";
import {checkDependentBrowserRun,dependentBrowsers} from "./candidate-dependent-contract.mjs";
import {checkedCallbackCases} from "./candidate-npm-checked-positions.mjs";
import {proofSuite,proofLean,proofCaller} from "./candidate-npm-callback-proof.mjs";
import {checkedNamedContracts,intervalKeys} from "./successor-npm-checked-contract.mjs";
import {checkedNpmLane} from "./successor-npm-checked-origin.mjs";
import {checkFieldResolution as checkNamedResolution} from "./successor-npm-field-positions.mjs";

const hash=v=>assert.match(v,/^[a-f0-9]{64}$/u),routes=["ordinary","reviewed"],sites=["callback-parameter","callback-result"];
/**
 * Do not grant proof erasure for a checked result unless both the observed own keys and the
 * separate strict caller agree with the Lean source and the installed public metadata.
 *
 * @param r - Independently authenticated compact receipt for one successful suite.
 * @param repair - Require the separately pinned repaired release.
 */
export function namedCallbackPositions(r,repair=false)
{
	const {suite,base,named,hosted}=r;
	const lane=checkedNpmLane(suite,hosted.run,hosted.job,repair);
	assert.deepEqual([r.schemaVersion,r.scope,r.candidate,r.verifier,hosted.attempt,hosted.suiteConclusion],[1,repair?"repaired-stock-npm-callbacks":"successor-stock-npm-callbacks",lane.artifactProduct,lane.verifier,1,"success"]);
	assert.ok(["success","failure"].includes(hosted.conclusion));assert.ok([hosted.run,hosted.job,hosted.upload,hosted.bytes].every(n=>Number.isSafeInteger(n)&&n>0));
	assert.ok(hosted.bytes<=100*2**20);assert.match(hosted.digest,/^sha256:[a-f0-9]{64}$/u);hash(r.log);
	assert.deepEqual([base.candidate,base.verifier,base.suite],[r.candidate,r.verifier,suite]);
	return installedCallbackRows(base,named);
}
/**
 * Derive positions from a pair of fixed-source build and installed-consumer observations.
 * Historical controls may exercise this function but do not satisfy the successor origin gate.
 *
 * @param base - Original checked build comparison.
 * @param named - Stock resolver and actual public caller records.
 */
export function installedCallbackRows(base,named)
{
	const {suite}=base,proof=suite===proofSuite,s=checkedCallbackCases[suite];assert.ok(s);
	assert.deepEqual([named.schemaVersion,named.candidate,named.verifier,named.suite,named.comparison],[1,base.candidate,base.verifier,suite,sha256(canonicalJson(base))]);
	assert.deepEqual(base.rows.map(v=>v.route),routes);assert.deepEqual(named.routes.map(v=>v.route),routes);
	assert.deepEqual(Object.keys(base.originals).sort(),["first","second"]);
	for(const b of Object.values(base.originals))
	{hash(b.checks.report);hash(b.checks.verified);hash(b.tap);}
	const [pkg,,expected]=checkedNamedContracts[suite],{sources}=named;
	assert.equal(sources.original,base.inputs["tests/fixtures/"+suite+"-consumers/javascript.mjs"]);assert.equal(sources.typed,s.source);
	if(proof)assert.deepEqual([sources.lean,sources.original,sources.probe,sources.proofTypes],[proofLean,proofCaller,"3d9dca49617ea745088c118030343c7ea1e0c1c5a16a808a833abad841fb4525","0a8f9721bba147904a730b00a37b7412e521e91ea6935ba2ac32bb013aeecc94"]);
	else assert.equal(sources.caller,sources.original);
	const keys=[];for(const [i,v] of named.routes.entries())
	{
		const b=base.rows[i],f=v.facts,{profiles: p}=v.clients,node=p["node-javascript"],ts=p["node-typescript"];
		assert.deepEqual(Object.keys(p).sort(),[...npmContractProfiles].sort());assert.equal(v.clients.original,sources.caller);
		assert.deepEqual([f.binding,f.component,f.runtime,f.receipt,f.ir,f.positions],[b.binding,b.component,b.runtime,b.receipt,b.ir,sites]);
		assert.deepEqual([ts.component,ts.runtime,ts.receiptSha256,ts.declarationsSha256,ts.sourceSha256,ts.emittedSha256,ts.relocated],[f.component,f.runtime,f.receipt,f.declarations,s.source,b.typed.emittedSha256,true]);
		assert.deepEqual(ts.result,{argument: s.argument,reply: s.reply,recovered: s.recovered,badArgument: true,badReply: true});
		assert.deepEqual(ts.result,b.typed.result);assert.deepEqual([node.observation,node.relocated],[expected,true]);assert.deepEqual(ts.resolved,node.resolved);
		checkNamedResolution(pkg,node.resolved,f,[]);assert.match(node.node,/^v22\.\d+\.\d+$/u);assert.equal(ts.node,node.node);
		for(const profile of dependentBrowsers)
		{
			const realm=p[profile],fw=realm.browser.framework;assert.equal(fw.length,profile==="browser-react"?3:0);checkNamedResolution(pkg,realm.resolved,f,fw);
			for(const name of [pkg,"@lean-bridge/runtime"])assert.deepEqual(realm.resolved.packages[name],node.resolved.packages[name]);
			checkDependentBrowserRun(profile,realm,f,o=>{
				assert.match(o.hostVersion,/^\d+\.\d+/u);assert.deepEqual(o,{profile,module: pkg,schemaVersion: 1,hostVersion: o.hostVersion,realm: profile==="browser-worker"?"dedicated-worker":"window",results: expected});
			});
		}
		if(proof)
		{
			const {manifest,contract,typescript: t}=v.proof;hash(manifest);
			assert.deepEqual(contract,{record: "lean:CallbackCheckedRecords.Interval",declaration: "lean:CallbackCheckedRecords.callHost",constructor: "CallbackCheckedRecords.mkInterval",erased: "ordered",payload: ["lo","hi"],positions: sites});
			assert.deepEqual([t.sourceSha256,t.resolved,t.result,t.relocated,t.component,t.runtime,t.receiptSha256,t.declarationsSha256],[sources.proofTypes,node.resolved,intervalKeys,true,f.component,f.runtime,f.receipt,f.declarations]);
			assert.deepEqual(t.result,node.observation.proof);hash(t.emittedSha256);assert.equal(t.compilerSha256,ts.compilerSha256);
		}
		else assert.ok(!Object.hasOwn(v,"proof"));
		for(const host of npmContractProfiles)for(const shape of proof?[s.shape,"proof"]:[s.shape])for(const site of sites)keys.push([host,shape,i?"reviewed-ir":"ordinary-source",site].join("/"));
	}
	const [a,b]=base.rows;assert.notEqual(a.receipt,b.receipt);assert.notEqual(a.component,b.component);assert.equal(a.runtime,b.runtime);
	assert.equal(new Set(keys).size,keys.length);return keys.sort();
}
