/** Only the ordinary and reviewed Rust iterator signatures are established by these four crate pairs. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {rustLockPackages} from "../../tests/helpers/rust-task-install.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {dialsRoutes,checkDialsProtocols} from "./candidate-dials.mjs";
import {dialsCratePair} from "./candidate-rust-immediate-install.mjs";
import {checkRustDialsInstall,rustDialsProducer} from "./candidate-rust-dials-archive.mjs";
import {addPinnedSuiteCells} from "./candidate-pinned-suite-cells.mjs";
const hash=x=>sha256(canonicalJson(x)),hex=v=>assert.match(v,/^[a-f0-9]{64}$/u),load=p=>readFileSync(new URL("../../"+p,import.meta.url));
const trees=["be6b801961072ed9be7a62e884f04c2f684173de6fd529ca4f68397e8011ad9e","0b9d8dceb6ee6aebc96a68ba38391bdcabeff2d108ed80caf5352b316af8f0f7"];
const original=[16313903863,16313297602],builds=["29daa44a889eb25c4e2e1c3dfada3fa2a8eef8bc732d786585c71c162efbb091","fa16f1b611ce6f21cdaaa8cab812103533764c641001dac361e8a779819e9302"];
export function rustImmediateKeys(r){
	const {verifier,run,job}=rustDialsProducer,{hosted}=r;
	assert.deepEqual([r.schemaVersion,r.scope,r.candidate,r.verifier,hosted.run,hosted.job,hosted.attempt],[1,"installed-rust-synchronous-iterator",corpusCandidate,verifier,run,job,1]);
	for(const v of [r.routes,r.reinstalled,hosted.uploads])assert.deepEqual(Object.keys(v).sort(),dialsRoutes);
	const inputs={client:load("tests/fixtures/native-immediate-cursor/consumer.rs"),boundary:load("tests/fixtures/candidate-rust-immediate/observations.rs")};
	const deps=rustLockPackages(load("src/backends/rust/sync-component.lock").toString()).filter(p=>p.source),groups={},components=new Set(),providers=new Set(),receipts=new Set();
	hex(r.log);
	for(const [i,route] of dialsRoutes.entries()){
		const {group:g,trials}=r.routes[route],a=hosted.uploads[route];
		assert.equal(a.id,original[i]);assert.ok(a.bytes>0&&a.bytes<=192*2**20);assert.match(a.digest,/^sha256:[a-f0-9]{64}$/u);
		assert.equal(hash(g.sources),"cda1a24cf4444e5aa8bbff2015b16a2d9d2cb1aa6ee7d956dc46dfe4ff897176");assert.equal(trials.length,2);
		const pair=[];
		for(const [j,t] of trials.entries()){
			const s=t.semantic;assert.deepEqual([t.candidate,t.verifier,t.route,t.pass,t.sources],[corpusCandidate,verifier,route,["first","second"][j],g.sources]);
			assert.deepEqual([s.tree,s.ir],[trees[i],"b26cf57c3b128a499fc8fa091faa4f62a968110882f133f861ad06e1609ca40e"]);checkDialsProtocols(s.sites);
			assert.equal(hash(s),builds[i]);hex(s.receipt);hex(s.elaboration);receipts.add(s.receipt);
			const pkgs=dialsCratePair(Object.values(s.packages)),{component,provider}=pkgs;assert.deepEqual(pkgs,s.packages);
			const sums={...s.install.inner};hex(sums.component);hex(sums.runtime);components.add(component.artifacts[0].sha256);providers.add(provider.artifacts[0].sha256);
			const crates={pair:pkgs,hashes:sums,publicApi:s.install.publicApi,dependencies:[...deps,{name:provider.name,version:provider.version,source:"registry+https://github.com/rust-lang/crates.io-index",checksum:provider.artifacts[0].sha256}]};
			checkRustDialsInstall(s.install,crates,inputs);checkRustDialsInstall(r.reinstalled[route],crates,inputs);
			assert.deepEqual(r.reinstalled[route],s.install);pair.push({original:hash(t),semantic:hash(s)});
		}
		assert.notEqual(pair[0].original,pair[1].original);assert.deepEqual(g,{candidate:corpusCandidate,verifier,route,trials:pair,sources:g.sources});groups[route]=hash(g);
	}
	assert.deepEqual([receipts.size,components.size,providers.size],[2,2,1]);assert.equal(hash(groups),r.comparison);
	return dialsRoutes.map(route=>"rust/iterator/"+route+"/signature");
}
export function addRustImmediateCells(exact,ledger,read){
	if(!ledger.rustImmediate)return 0;
	assert.deepEqual(ledger.rustImmediate.verification,{run:48364272743,job:148518879602,artifact:16314234069});
	return addPinnedSuiteCells(exact,ledger,read,{accepted:{immediate:["rustImmediate","23449338db12dd36055efd220a001ae454adf118e2175412f00c24a065f491a3"]},prefix:"rust-",keys:rustImmediateKeys});
}
