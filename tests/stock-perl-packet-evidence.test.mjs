/** @file Validate Packet observations from stock CPAN clients. */
import assert from "node:assert/strict";
import test from "node:test";
import {readFile} from "node:fs/promises";
import {sha256} from "../src/capsule/node.mjs";
import {earlierPerlPackets} from "../scripts/lib/repaired-perl-packet-builds.mjs";
import {checkStockPacketApplication} from "../scripts/lib/stock-perl-packet-evidence.mjs";
import {checkPacketPackageGraph} from "../scripts/lib/repaired-perl-packet-builds.mjs";
import {checkPacketBatch,checkStockPacketOrigin,compareStockPacketInstalls,qualifyStockPerlPackets,stockPacketControlPin,stockPacketRepairPin,unpackStockPerlPackets} from "../scripts/lib/stock-perl-packet-batch.mjs";
test("48 independent repaired CPAN installs qualify ten unique public field positions, never a position twice",async()=>{
	const load=async(id,pin)=>unpackStockPerlPackets(await readFile(new URL("../docs/evidence/package-repair-f3376a0/perl-packet-stock-"+id+".json.gz",import.meta.url)),pin);
	const c=await load("control",stockPacketControlPin),r=await load("installs",stockPacketRepairPin),old=await earlierPerlPackets();
	const ids=await qualifyStockPerlPackets(old,c,r,new Set());
	assert.deepEqual(ids.sort(),["alias","list","result","tuple","variant"].flatMap(s=>["ordinary-source","reviewed-ir"].map(route=>"perl/"+s+"/"+route+"/field")));
	assert.equal(r.groups.flatMap(g=>g.client.installs).length,48);
	await assert.rejects(qualifyStockPerlPackets(old,c,r,new Set([ids[0]])),/already credited/);
	for(const edit of [
		v=>v.groups.pop()
		, v=>{v.groups[0].captures[1].author=v.groups[0].captures[0].author;}

		, v=>{v.groups[1].upload=v.groups[0].upload;}
		, v=>{v.groups[5].client.installs[7].relocated[1]="unobserved";}]){
		const bad=structuredClone(r);edit(bad);await assert.rejects(checkPacketBatch(old,bad,true));
		}
});
test("the green repaired CPAN job binds the original upload and log to its exact suite and route",()=>{
	const v={
		suite: "aliases"
		, route: "ordinary-source"
		, upload: {id: 16667515676,bytes: 52536120,digest: "sha256:19b2f87f7ad13759c67a902d01b1f97d9107f02e8ecd3aeccdc282db01010d3e"}
		, log: "f217ee2f3434309b3043127079acd15f788379f9437ff7dc72a71acabfa2c00f"};
	checkStockPacketOrigin(v);
	for(const change of [{route: "reviewed-ir"},{suite: "variants"},{log: "1".repeat(64)},{upload: {...v.upload,bytes: v.upload.bytes-1}}])
		assert.throws(()=>checkStockPacketOrigin({...v,...change}));
});
test("stock packet clients must resolve both archives by component name and reuse the installed caller after the move",async()=>{
	const read=p=>readFile(new URL("../"+p,import.meta.url)),old=await earlierPerlPackets(),ref=old.records.compounds["ordinary-source"];
	const raw=await read("docs/evidence/package-repair-f3376a0/perl-packet-control-compounds-ordinary.json");
	assert.equal(sha256(raw),"654d43258ca4d199e3dde0c687f6777f88cfc67d350d2b6d8d6bab354564d5e5");
	const control=JSON.parse(raw),inputs={client: {perl: await read("tests/fixtures/compound-consumers/perl.pl")},bounds: {perl: await read("tests/fixtures/candidate-perl-packet-fields/compounds.pl")}};
	const check=x=>checkStockPacketApplication(x,ref,inputs);assert.equal(check(control).semantic,ref.group.trials[0].semantic);
	assert.deepEqual([control.group,control.originals],[ref.group,ref.originals]);
	const reversed=structuredClone(control);reversed.entries.reverse();assert.deepEqual(check(reversed),check(control));
	for(const edit of [
		r=>r.stock.pop()
		, r=>r.entries[1]=r.entries[0]
		, r=>r.entries[0].artifacts=r.entries[1].artifacts
		, r=>r.stock[1].resolutions[0].requested.push("LeanBridge::Runtime")
		, r=>r.client.installs[1].relocated.output="ok"
		, r=>r.client.installs[3].traces.component.operation="prebuilt-xs"
		, r=>r.client.installs[3].interpreter.executableSha256=r.interpreters["5.38.2-threaded"]]){
		const bad=structuredClone(control);edit(bad);assert.throws(()=>check(bad));
		}
});
test("all six authenticated packet controls agree with their hosted callers and dependency graphs",async()=>{
	const raw=await readFile(new URL("../docs/evidence/package-repair-f3376a0/perl-packet-stock-control.json.gz",import.meta.url));
	const pin=stockPacketControlPin;
	const batch=unpackStockPerlPackets(raw,pin),old=await earlierPerlPackets();
	assert.throws(()=>unpackStockPerlPackets(raw.subarray(0,-10),pin));
	const truncated=raw.subarray(0,-10);assert.throws(()=>unpackStockPerlPackets(truncated,sha256(truncated)));
	const ids=await checkPacketBatch(old,batch,false);assert.equal(new Set(ids).size,10);
	await assert.rejects(qualifyStockPerlPackets(old,batch,batch,new Set()),assert.AssertionError);
	assert.equal(batch.groups.flatMap(g=>g.client.installs).length,48);
	for(const g of batch.groups)
{
		checkPacketPackageGraph(g.entries);
		compareStockPacketInstalls(g,g);const copy=structuredClone(g);
		copy.client.installs[1].files="1".repeat(64);compareStockPacketInstalls(g,copy);
		copy.client.installs[1].traces.runtime.operation="other";assert.throws(()=>compareStockPacketInstalls(g,copy));
		const broken=structuredClone(g.entries);broken.find(p=>p.role==="component").requires[0].version="wrong";assert.throws(()=>checkPacketPackageGraph(broken));
		assert.throws(()=>checkPacketPackageGraph([g.entries[0],g.entries[0]]));
}
	await assert.rejects(()=>checkPacketBatch(old,batch,true));
	for(const edit of [
		b=>b.groups.pop()
		, b=>b.groups[1]=b.groups[0]
		, b=>b.groups[2].upload=b.groups[0].upload
		, b=>b.groups[0].stock[0].abi=b.groups[0].stock[1].abi
		, b=>b.groups[4].client.installs[1].relocated.output="ok"
		, b=>b.groups[5].comparison="0".repeat(64)]){
		const bad=structuredClone(batch);edit(bad);await assert.rejects(()=>checkPacketBatch(old,bad,false));
		}
});
