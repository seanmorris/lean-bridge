/** @file Check independent Perl Packet builds. */
import assert from "node:assert/strict";
import test from "node:test";
import {readFile} from "node:fs/promises";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {earlierPerlPackets,repairedPacketSources,checkRepairedPacketPair} from "../scripts/lib/repaired-perl-packet-builds.mjs";
import {perlPacketPins} from "../scripts/lib/candidate-perl-packet-fields.mjs";
import {workshopPackageProduct} from "../scripts/lib/workshop-package-repair.mjs";
const hash=v=>sha256(canonicalJson(v));
test("two real packet clients, the shared runtime, both XS modes and independent roots are required for every field",async()=>{
	const old=await earlierPerlPackets(),verifier="f".repeat(40),seen=new Set();
	for(const [suite,short] of Object.entries({compounds: "compound",aliases: "alias",variants: "variant"}))for(const route of ["ordinary-source","reviewed-ir"])
{
		const ref=old.records[suite][route],{release}=ref,sources=repairedPacketSources(ref.group.sources),cfg={route},read=f=>readFile(new URL("../tests/fixtures/"+f,import.meta.url));
		const inputs={sources,client: {perl: await read(short+"-consumers/perl.pl")},bounds: {perl: await read("candidate-perl-packet-fields/"+suite+".pl")}};
		const group={...ref.group,verifier,candidate: workshopPackageProduct,sources},trials=["first","second"].map(pass=>{
			const capture={
				product: workshopPackageProduct
				, pass
				, route
				, author: sha256(suite+route+pass+"author")
				, output: sha256(suite+route+pass+"release")
				, targets: ["cpan"]
				, cache: {policy: "off",directory: null}
				, tree: release.sourceTree
				, binding: release.binding
				, model: release.model
				, config: hash(cfg)
				, review: route==="reviewed-ir"?perlPacketPins[suite].review:null
				, nativeRuntime: ref.packages.runtime.runtime
				, perlRuntime: ref.packages.runtime.bindingRuntime
				, receipt: release.receipt,archives: release.archives};
			return {pass,route,capture,release,clients: {perl: ref.originals[pass]}};
		});
		group.trials=trials.map((t,i)=>({original: hash(t),semantic: ref.group.trials[i].semantic}));
		const check=(rows,roots=new Set())=>checkRepairedPacketPair(suite,route,ref,group,rows,inputs,cfg,roots,verifier);
		assert.equal(check(trials,seen).length,2);
		if(suite==="compounds"&&route==="reviewed-ir")for(const edit of [
			v=>v.pop(),v=>v[1].capture.output=v[0].capture.author

			, v=>delete v[1].capture.archives.runtime
			, v=>v[0].capture.review=null
			, v=>v[0].capture.cache.policy="read"
			, v=>v[1].clients.perl.installs.pop()]){
			const bad=structuredClone(trials);edit(bad);assert.throws(()=>check(bad));
			}
}assert.equal(seen.size,24);
});
