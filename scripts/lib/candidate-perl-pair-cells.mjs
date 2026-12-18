/** @file Admit only the two CPAN Gauge host-object field positions demonstrated by installed applications. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {perlPairBindings,perlPairTrees} from "./candidate-perl-pair-project.mjs";
import {pairOrders,pairRoles} from "./candidate-perl-pair-client.mjs";
import {perlPairProducer,primaryPairRoutes,pairRoutes} from "./candidate-perl-pair-replay.mjs";
import {perlProofConfigs,perlProofModes} from "./candidate-perl-proof.mjs";

const hash=v=>sha256(canonicalJson(v)),hex=h=>assert.match(h,/^[a-f0-9]{64}$/u);
const receipt="6f6016a6960ef4bce2ea079a125fa5aec91d6dba7c455bbb66533b3e47d7987a";
const verified={
	run: 48439067326
	, job: 148785579103
	, attempt: 1
	, verifier: "60cee5a0df79ff5c7f44ba06451c5e912098fe80"
	, upload: 16351396537
	, bytes: 19832
	, digest: "sha256:c429e7ee4edc4ee1a4264eadc949272438df2f6878ab260c4e1ad963123d1c84"
	, log: "15b5f38b6698ecc96b87eb26b41c5713cd3ccfc43da189f86b0b9a4dd1c12b48"
};
/**
 * Replay the receipt's contract, original/fresh installation pairs and terminal job events.
 *
 * @param r - The canonical, independently reinstalled CPAN receipt.
 */
export function perlPairFieldKeys(r)
{
	assert.deepEqual([r.schemaVersion,r.scope,r.candidate,r.producer,r.run,r.job],[1,"installed-cpan-pair-host-fields",corpusCandidate,perlPairProducer.verifier,perlPairProducer.run,perlPairProducer.job]);
	assert.equal(r.log,"5e3b22b5a542b6ba4663f35fc2562578b940294bc0f7cc6980b6c56812df4f99");
	assert.equal(r.comparison,"190da7692410df4c47aec4a54968b3d64743b7e18d1354b0b68e149ee81edc8f");
	assert.equal(hash(r.uploads),"6bd886e58960cfafbf964b21c609654bcacaf8296d865acda22e37c151213f90");
	assert.equal(hash(r.history),"96954c7427431a5deaf8f5345a0ac19dd00a573dab91cf6da6ef4c6d987d91c7");
	assert.equal(hash(r.sourceFiles),"0058b0a8a52e52822365b91868339c65ef97a43b0fba69c22e18a339c7995a8d");
	assert.deepEqual(r.tools.replay,r.tools.producer);assert.deepEqual(Object.keys(r.tools.replay).sort(),perlProofConfigs);
	assert.equal(new Set(Object.values(r.tools.replay)).size,4);Object.values(r.tools.replay).forEach(hex);
	assert.deepEqual(Object.keys(r.facts).sort(),[...pairRoutes].sort());
	const facts=r.facts;
	for(const route of pairRoutes)
	{
		const f=facts[route],peer=route==="peer",p=f.packs.component;
		assert.deepEqual([f.tree,f.binding],[perlPairTrees[route],perlPairBindings[route]]);
		assert.deepEqual(f.packs.runtime,facts.peer.packs.runtime);
		assert.equal(p.module,peer?"LeanBridge::Inspector":"LeanBridge::Gauge");
		assert.deepEqual([p.runtime,p.native],[f.packs.runtime.runtime,f.packs.runtime.native]);
		assert.deepEqual(f.sites,peer?{member: "host:meter.Box",peer: "lean:Inspector.increment"}
			:{record: "lean:Gauge.Pair",member: "host:meter.Box",fields: ["lead","spare"],operation: "lean:Gauge.flip",position: "field"});
	}
	assert.equal(new Set(pairRoutes.map(rt=>facts[rt].packs.component.archive)).size,3);
	const outputs={"installed.pl": "record identity, Math::BigInt copy, exception identity and cross-package last owner passed\n"
		, "failures.pl": "partial result released the meter, invalid input made no call, foreign owner refused and binding remained usable\n"};
	assert.deepEqual(r.behavior,pairOrders.flatMap(order=>Object.entries(outputs).map(([client,output])=>({client,order,output,source: r.sourceFiles["tests/fixtures/perl-host-record/"+client]}))));
	const locs=["first","second"].flatMap(p=>primaryPairRoutes.flatMap(rt=>perlProofConfigs.flatMap(c=>perlProofModes.map(m=>[p,rt,c,m].join("/")))));
	assert.deepEqual(r.installs.map(x=>x.loc),locs);
	for(const x of r.installs)
	{
		const [,route,abi,mode]=x.loc.split("/");
		assert.equal(x.behavior,hash(r.behavior));[x.original,x.fresh].forEach(hex);
		for(const pair of [x.traces,x.loaded,x.files])
		{assert.equal(pair.length,2);pair.forEach(hex);}
		assert.equal(x.traces[0],x.traces[1]);assert.equal(x.loaded[0],x.loaded[1]);
		assert.equal(x.roles.length,2);assert.deepEqual(x.roles[0],x.roles[1]);
		assert.deepEqual(Object.keys(x.roles[0]).sort(),[...pairRoles].sort());
		for(const [role,pack] of [["Runtime",facts[route].packs.runtime],["Gauge",facts[route].packs.component],["Inspector",facts.peer.packs.component]])
		{
			const e=x.roles[0][role];assert.equal(e.archive,pack.archive);[e.receipt,e.trace,e.xs].forEach(hex);
			assert.equal(e.operation,mode==="build-xs"?"generated-xs-only":"prebuilt-xs");
			if(mode==="prebuilt-only")assert.equal(e.xs,pack.variants.find(v=>v.abi.api_version===abi.split(".")[1]&&v.abi.useithreads===(abi.endsWith("-threaded")?"define":""))?.sha256);
		}
	}
	const events=r.installs.map(x=>x.loc+" independently reinstalled and verified "+hash(x));
	events.push("Verified independent CPAN Gauge field receipt "+hash(r));
	assert.equal(hash(events),"3dd1698ebb5229e15347808d46162dc63b696f5db42d17172b097a099cd07e4f");
	return primaryPairRoutes.map(route=>"perl/host-object/"+route+"/field");
}
/**
 * Add the two keys atomically, never granting extra coverage for a peer, ABI or install mode.
 *
 * @param exact - Map of installed cases already accepted.
 * @param ledger - Frozen candidate's exact-archive ledger.
 * @param read - Read a committed receipt by its stem.
 */
export function addPerlPairFieldCells(exact,ledger,read)
{
	const pin=ledger.perlPairFields;if(!pin)return 0;const name="perl-pair-fields",b=read(name),r=JSON.parse(b);
	assert.equal(ledger.candidate,corpusCandidate);assert.equal(pin.voComment,6375);assert.equal(pin.sha256,receipt);
	assert.deepEqual(pin.verification,verified);assert.equal(b.toString(),canonicalJson(r));assert.equal(sha256(b),receipt);
	const keys=perlPairFieldKeys(r);for(const k of keys)assert.ok(!exact.has(k),k);
	for(const k of keys)exact.set(k,{evidence: name,voComment: pin.voComment});return keys.length;
}
