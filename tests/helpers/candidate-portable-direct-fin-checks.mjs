/** @file Check that public declarations preserve the bounds independently of compiler success. */
import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync} from "node:fs";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {addPortableDirectFinCells} from "../../scripts/lib/candidate-portable-direct-fin-cells.mjs";
import {reviewedScalarHostIr} from "./reviewed-scalar-host-fixture.mjs";
import {checkPortableFinApi,portableFinApiHashes} from "../../scripts/lib/candidate-portable-direct-fin-trial.mjs";

test("all published portable Fin declarations distinguish argument bounds from result bounds",async()=>{
	const zero="0".repeat(64),library="libnative_fin.so";
	const sample={library,libraries: Object.fromEntries([library,"libleanshared.so","liblean_bridge_native.so"].map(n=>[n,zero]))};
	for(const [p,label,entry] of [["python","Python","lean_native_fin/__init__.pyi"],["ruby","Ruby","lib/lean_bridge/native_fin.rb"],["rust","Rust","src/lib.rs"]])
	{
		const {["compileCopied"+label+"Model"]: model}=await import("../../src/backends/"+p+"/copied-model.mjs");
		const {["renderCopied"+label+"Package"]: render}=await import("../../src/backends/"+p+"/copied-values.mjs");
		const files=render(model(reviewedScalarHostIr()),...p==="ruby"?[]:[sample,{name: "native-fin",version: "1.0.0"}]),text=files[entry];
		assert.equal(checkPortableFinApi(p,text),portableFinApiHashes[p]);
		for(const [from,to] of [["arg0 < 0.","arg0 < 1."],["result < 7.","arg0 < 7."],["arg1 < 4.","arg0 < 4."],["result < 1180591620717411303424.","result < 4294967296."]])
		{assert.ok(text.includes(from));assert.throws(()=>checkPortableFinApi(p,text.replaceAll(from,to)));}
	}
});

const read=k=>readFileSync(new URL("../../docs/evidence/candidate-226b7fe8/"+k+".json",import.meta.url));
test("two interpreter floors count as one Python position, while Ruby and Rust each need their own callers",()=>{
	const exact=new Map(),ledger=JSON.parse(read("ledger"));assert.equal(addPortableDirectFinCells(exact,ledger,read),12);
	const want=["ordinary-source","reviewed-ir"].flatMap(r=>["python","ruby","rust"].flatMap(h=>["parameter","result"].map(p=>[h,"fin",r,p].join("/"))));
	assert.deepEqual([...exact.keys()].sort(),want.sort());assert.throws(()=>addPortableDirectFinCells(exact,ledger,read));assert.equal(exact.size,12);
});
test("rehashed portable receipts cannot reuse trials, omit an ABI floor, swap source routes, or change published bounds",()=>{
	const ledger=JSON.parse(read("ledger")),base=JSON.parse(read("portable-direct-fin"));
	for(const edit of [
		v=>{v.originals[1]=v.originals[0];},v=>{v.originals[1].clients.python.pop();}
		, v=>{v.originals[0].clients.ruby[0].observations.pop();}
		, v=>{v.release.sourceTree=base.routes["reviewed-ir"].release.sourceTree;}
		, v=>{v.originals[1].clients.rust[0].sourceRemoved=false;}
		, v=>{v.packages.ruby.api=v.packages.python.api;}
		, v=>{v.originals[0].clients.python[0].observations[1].outputs[1]="direct-fin: 7 0 0 slot:14\n";}
		, v=>{v.packages.rust.vendor.lock=v.packages.rust.archive;}
		, v=>{v.packages.python.adapter=v.packages.python.runtime;}]){
		const r=structuredClone(base);edit(r.routes["ordinary-source"]);const raw=Buffer.from(canonicalJson(r)),exact=new Map();
		assert.throws(()=>addPortableDirectFinCells(exact,{...ledger,portableDirectFin: {...ledger.portableDirectFin,receipt: sha256(raw)}},()=>raw));assert.equal(exact.size,0);
		}
});
