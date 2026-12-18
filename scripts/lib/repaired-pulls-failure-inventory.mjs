/** @file Attribute the two failure signatures only to the exact installed Pulls handoffs and the realms that observed them. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {npmContractProfiles} from "./candidate-npm-contracts.mjs";
import {faultDigest} from "./candidate-ledger-fault-contract.mjs";
import {failureResult} from "./repaired-pulls-failure-clients.mjs";
export const pullsFaultSources={
	"calls.d.mts": "28869528d3274bc4a1c5dab3ba74b6f6193f0426f395f8fcfe6db3b148865431"
	, "calls.mjs": "5602a49e36b1121e0ad9c141f64751740962d0999d76676e9e3e6bc28029984e"
	, "fault.wasm": faultDigest
	, "page.mjs": "2f59636d693296a39fd880c174a1c4e8a65a58bc52ffa748580411a0f95f59a3"
	, "typed.mts": "54b0f7cd9c1a10e17652c4db1a2eb9fcea1b0ca50d793001bbf6d6cfaafa952b"
	, "worker.mjs": "625ba8e0133fa95b889c1a028219291ef7c93378cc62ec1f14bfc056f76c2990"
};
/**
 * Join each execution to the already qualified synchronous iterator release. Do not credit a single-build rehearsal.
 *
 * @param parent - Authenticated Pulls section of the synchronous gap release bundle.
 * @param r - New installed typed error, invalid argument and terminal fault observations.
 */
export function pullsFailurePositions(parent,r)
{
	assert.equal(sha256(canonicalJson(parent)),"7c7bf956be44c52915a3f1fcf63d65b016a07b80a4eed4e6d0e33ca3ba4ac18b");
	assert.equal(parent.module,"Pulls");assert.equal(parent.scope,"replayed-repaired-named-sync-gap");
	assert.deepEqual([r.scope,r.product,r.verifier,r.hosted],["reinstalled-pulls-declared-failures",parent.product,parent.verifier,parent.provenance]);
	const names=["ordinary","reviewed"],ids=[];
	assert.deepEqual(r.rows.map(x=>[x.build.route,x.pass]),names.flatMap(n=>["first","second"].map(p=>[n,p])));
	for(const row of r.rows)
	{
		const f=row.build,expected=parent.builds.rows.find(b=>b.route===f.route);assert.deepEqual(f,expected);
		assert.deepEqual(row.sources,pullsFaultSources);
		assert.deepEqual(row.contract,{effect: "EIO",alternatives: ["EIO_Pulls_checked","Step_Pulls_checked"],unexpected: "poison-runtime"});
		const record=parent.independent.groups.node.find(n=>n.route===f.route),graph=record.resolved;
		assert.deepEqual(row.named.resolved,graph);assert.deepEqual([row.named.node,row.named.typed,row.named.relocated],[failureResult(false),failureResult(false),true]);
		assert.equal(row.toolchain.compiler,record.compiler);assert.equal(row.toolchain.typescript,record.tsc);assert.match(row.named.emitted,/^[a-f0-9]{64}$/u);
		assert.notEqual(row.named.emitted,pullsFaultSources["typed.mts"]);assert.deepEqual(Object.keys(row.browsers).sort(),["plain","react"]);
		const browserParent=parent.independent.groups.browser.find(b=>b.route===f.route);
		assert.deepEqual(row.react.resolved,browserParent.resolved);
		const framework=["react","react-dom","scheduler"].map(name=>{
			const {version,archive: digest}=browserParent.resolved.packages[name];
			return {name,version,archive: "framework/"+name+"-"+version+".tgz",sha256: digest};
		});assert.deepEqual(row.react.framework,framework);
		for(const [kind,b] of Object.entries(row.browsers))
		{
			const react=kind==="react";assert.deepEqual([b.resolved,b.framework],[react?row.react.resolved:graph,react?row.react.framework:[]]);
			assert.deepEqual(b.assets,[f.main,f.side,faultDigest].sort());
			assert.equal(b.entrySha256,react?pullsFaultSources["page.mjs"]:"585f111e1c12e6f1c3b351d14e47ca7b9b198788921fac9637634f7261d0ded4");
			assert.deepEqual(Object.keys(b.first).sort(),["chromium","firefox","webkit"]);assert.deepEqual(b.first,b.relocated);
			for(const engine of Object.values(b.first))
			{
				assert.match(engine.version,/^\d+(?:\.\d+)+$/u);
				assert.deepEqual(engine.observations,react?{react: failureResult(true)}:{page: failureResult(false),worker: failureResult(true)});
			}
		}
	}
	for(const h of npmContractProfiles)for(const route of ["ordinary-source","reviewed-ir"])for(const shape of ["declared-error","eio"])ids.push([h,shape,route,"signature"].join("/"));
	return ids.sort();
}
