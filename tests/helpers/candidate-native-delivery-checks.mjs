/** @file Mutation checks for the verifier; synthetic rows are never package evidence. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { compareNativeDelivery,nativeDeliveryTests } from "../../scripts/lib/candidate-native-delivery.mjs";
import { checkCorpusTap } from "../../scripts/lib/candidate-npm-corpus.mjs";
import { nativePulseCells } from "../../scripts/lib/candidate-native-pulse-cells.mjs";
import { sha256 } from "../../src/capsule/node.mjs";

const fixture = () => Object.fromEntries(["c","cpp"].map(host=>{
	const first = ["ordinary","reviewed"].map(route=>({
		route,profile: host,bindingIrSha256: "ir",runtimeIdentity: "runtime"
		, archive: host+"-"+route,consumerSha256: host,receiptSha256: host+"-"+route
	}));
	return [host,{first,second: structuredClone(first)}];
}));

test("Pulse compares both independent builds per host, not C tarballs against C++ tarballs",()=>{
	const sample = fixture();
	assert.deepEqual(compareNativeDelivery(sample),{c: sample.c.first,cpp: sample.cpp.first});
	for(const edit of [
		b=>{delete b.c.second;},b=>{delete b.cpp;},b=>b.cpp.first.reverse()
		, b=>{b.cpp.first[0].archive = b.c.first[0].archive;}
		, b=>{b.c.second[1].consumerSha256 = "different";}
		, b=>{b.cpp.second[0].receiptSha256 = "different";}
		, b=>{for(const rows of Object.values(b.c)) rows[0].runtimeIdentity = "different";}
		, b=>{for(const rows of Object.values(b.cpp)) rows[1].bindingIrSha256 = "different";}
	]) {
		const input = fixture(); edit(input); assert.throws(()=>compareNativeDelivery(input));
	}
});

test("Pulse requires distinct build and replay TAP from the selected original caller",()=>{
	for(const [host,phases] of Object.entries(nativeDeliveryTests))
	{
		const file = readFileSync(new URL("./"+host+"-task-installed.mjs",import.meta.url),"utf8");
		for(const [phase,title] of Object.entries(phases))
		{
			assert.ok(file.includes('test("'+title+'"'));
			const tap = "TAP version 13\n# Subtest: "+title+"\nok 1 - "+title+"\n1..1\n# tests 1\n# suites 0\n# pass 1\n# fail 0\n# cancelled 0\n# skipped 0\n# todo 0\n# duration_ms 1.0\n";
			checkCorpusTap(tap,title);
			assert.throws(()=>checkCorpusTap(tap,phases[phase==="build" ? "replay" : "build"]));
			assert.throws(()=>checkCorpusTap(tap.replace("# pass 1","# pass 0"),title));
		}
	}
});

test("direct native evidence cannot qualify synchronous iteration, another language, or unreproduced handoffs",()=>{
	const dir = new URL("../../docs/evidence/candidate-226b7fe8/",import.meta.url);
	const read = key=>readFileSync(new URL(key+".json",dir));
	const ledger = JSON.parse(read("ledger")), cells = nativePulseCells(ledger,read);
	assert.equal(cells.size,12);
	assert.ok(cells.has("cpp/async-iterator/reviewed-ir/signature"));
	for(const id of ["cpp/iterator/reviewed-ir/signature","rust/task/reviewed-ir/signature","c/task/ordinary-source/field","c/io/ordinary-source/signature"])
		assert.ok(!cells.has(id));
	assert.throws(()=>nativePulseCells(ledger,()=>read("nominal-subtype-native")),/Wrong Pulse receipt/u);
	for(const edit of [
		r=>r.results.cpp.pop(),r=>{delete r.originals.c.second;}
		, r=>{r.results.c[1].runtimeIdentity = "0".repeat(64);}
		, r=>{r.originals.cpp.second["ordinary/package-set-receipt.json"] = "a".repeat(64);}
		, r=>{r.results.cpp[1].archive = r.results.c[1].archive;}
	]) {
		const r = JSON.parse(read("native-pulse-delivery")); edit(r);
		const raw = Buffer.from(JSON.stringify(r)), pin = {...ledger.nativePulseDelivery,sha256: sha256(raw)};
		assert.throws(()=>nativePulseCells({...ledger,nativePulseDelivery: pin},()=>raw));
	}
});
