/** @file Separate the twenty Perl worker cases from repeated installations. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {addPerlWorkerCells,perlWorkerKeys} from "../../scripts/lib/candidate-perl-worker-cells.mjs";
const read=n=>readFileSync(new URL("../../docs/evidence/candidate-226b7fe8/"+n+".json",import.meta.url)),ledger=JSON.parse(read("ledger"));
test("32 CPAN installations support 20 Perl cases, never an extra peer, field, or synchronous iterator",()=>{
	const want=["ordinary-source","reviewed-ir"].flatMap(r=>[...["parameter","result","callback-parameter","callback-result"].map(k=>"perl/host-object/"+r+"/"+k),...["io","eio","declared-error","task","cancellation","async-iterator"].map(k=>"perl/"+k+"/"+r+"/signature")]);
	const map=new Map();assert.equal(addPerlWorkerCells(map,ledger,read),20);assert.deepEqual([...map.keys()].sort(),want.sort());const last=want.at(-1),bad=new Map([[last,"prior"]]);assert.throws(()=>addPerlWorkerCells(bad,ledger,read));assert.deepEqual([...bad],[[last,"prior"]]);
});
test("every CPAN runtime, primary, and peer must use the required XS mode for its own ABI",()=>{
	for(const change of [
		r=>{r.installs.pop();}
		, r=>{r.installs[0].evidence.Peer.xs="1".repeat(64);}
		, r=>{r.installs[1].evidence.Runtime.operation="prebuilt-xs";}
		, r=>{r.installs[1].evidence.Workshop.archive=r.installs[1].evidence.Peer.archive;}
		, r=>{delete r.packages.peer.sites["PeerJobs.ioBoxes"];}
		, r=>{r.tools["5.38.2-unthreaded"].binary=r.tools["5.38.2-threaded"].binary;}
		, r=>{r.observation.orders[0].policy.liveIdentities=1;}
		, r=>{r.hosted.uploads["second-reviewed"].upload=r.hosted.uploads["first-reviewed"].upload;}]){
		const r=JSON.parse(read("perl-workers"));change(r);assert.throws(()=>perlWorkerKeys(r));const b=Buffer.from(canonicalJson(r)),m=new Map();
		assert.throws(()=>addPerlWorkerCells(m,{...ledger,perlWorkers: {...ledger.perlWorkers,sha256: sha256(b)}},()=>b));assert.equal(m.size,0);
		}
});
