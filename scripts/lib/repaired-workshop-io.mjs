/** @file Check the synchronous IO export independently of the Workshop task/cancellation contracts. */
import assert from "node:assert/strict";
import {sha256} from "../../src/capsule/node.mjs";
import {checkExchangeNpmClient} from "./successor-npm-exchange-clients.mjs";
import {npmContractProfiles} from "./candidate-npm-contracts.mjs";
import {repairedWorkshopCases} from "./workshop-package-repair-observations.mjs";
export const ioClientHashes={
	"object-app.mjs": "ecdf5b464aa62a7f697c332e6f71e212b8eedef49c4ee52ae0be65142a8b973d"
	, "observe.mjs": "97b2d5af113aa66bcb929ab00cede0c3c8bf223c54e82acb6c7942086a6e68f6"
	, "observe.d.mts": "7e2e5cfc7b5db7ff2da7bc37fab8451c75d7bcf36ba71646e45528ae58a8bfd3"
	, "typed.mts": "269f868be88fb0dd522638fdce1f87f663e6ea3743c3ee094c38ec354dc78052"
};
export const ioResult={levels: [0,4294967295],order: ["return","throw","refused","recover"],calls: [3,1]};
export const ioPkg="@lean-bridge/workshop-host-example",ioPlain="52cacc8413e4a710fea197f34944dc298eab013787925aeee5f864a99d532a60";
export const ioObservation={page: ioResult,react: ioResult,worker: ioResult,text: "0:4294967295"};
/**
 * Independently qualify an immediate, failing IO export from the component's public IR.
 *
 * @param ir - Public binding read from the authenticated installed component archive.
 */
export function immediateWorkshopIo(ir)
{
	const ds=ir.declarations.filter(d=>d.id==="lean:Workshop.identity");assert.equal(ds.length,1);
	const [d]=ds,ext=d.source.extensions,site={name: d.name,source: d.source.declaration,resultMode: d.resultMode,effect: ext["lean-lang.org/effect"],members: ext["lean-bridge.dev/host-member-phases"].call};
	assert.deepEqual(site,{name: "identity",source: "Workshop.identity",resultMode: "value",effect: "IO",members: ["LeanBridge.Host.Javascript.Box.identity"]});
	assert.deepEqual(d.failure,{errors: ["error:IO.Error","error:JavaScriptHostException"],mode: "declared",unexpected: "poison-runtime"});
	assert.deepEqual(d.effects,["fails","host-call","nondeterministic","reads-resource"]);return site;
}
/**
 * Validate both real builds, all five hosts and the two clean deployments on each.
 *
 * @param parentRaw - Verified original product and immutable hosted builds.
 * @param r - Newly installed application and browser observations.
 */
export function workshopIoCases(parentRaw,r)
{
	repairedWorkshopCases(parentRaw);const p=JSON.parse(parentRaw),assets=f=>[f.core,f.main].sort(),ids=[];
	assert.deepEqual([r.scope,r.product,r.parent,r.hosted],["reinstalled-immediate-workshop-io",p.candidate,sha256(parentRaw),p.hosted]);
	const sources={...ioClientHashes,...Object.fromEntries(["object-node.mjs","object-react.mjs","object-worker.mjs"].map(n=>[n,p.sources[n]]))};
	assert.deepEqual(r.sources,sources);assert.deepEqual(r.toolchain,p.toolchain);
	assert.deepEqual(r.rows.map(v=>[v.route,v.pass]),["ordinary","reviewed"].flatMap(k=>["first","second"].map(b=>[k,b])));
	for(const [i,v] of r.rows.entries())
	{
		const f=p.rows[Math.floor(i/2)],{named,restoredReact}=v;
		assert.deepEqual([v.receipt,v.component,v.runtime,v.publicIr,v.declarations],[f.receipt,f.component,f.runtime,f.publicIr,f.declarations]);
		assert.deepEqual(v.site,{name: "identity",source: "Workshop.identity",resultMode: "value",effect: "IO",members: ["LeanBridge.Host.Javascript.Box.identity"]});
		assert.deepEqual([named.node.node,named.node.typed,named.node.relocated],[ioResult,ioResult,true]);assert.match(named.node.emitted,/^[a-f0-9]{64}$/u);assert.notEqual(named.node.emitted,sources["typed.mts"]);
		const engines=named.browsers.react.first;
		for(const e of Object.values(engines))
		{assert.match(e.version,/^\d+(?:\.\d+)+$/u);assert.deepEqual(e.observations,ioObservation);}
		checkExchangeNpmClient(named,{facts: f,node: named.node,react: restoredReact,pkg: ioPkg,report: {installedBytes: assets(f),sourceHashes: sources},engines,plainEntry: ioPlain,reactEntry: "object-react.mjs"});
		if(v.pass==="second")
		{
			assert.deepEqual({...v,pass: "first"},r.rows[i-1]);
			for(const h of npmContractProfiles)ids.push([h,"io",v.route==="ordinary"?"ordinary-source":"reviewed-ir","signature"].join("/"));
		}
	}
	assert.equal(new Set(ids).size,10);return ids.sort();
}
