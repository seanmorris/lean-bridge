/** @file Reject stale or duplicated WIT installs and libraries loaded from the wrong deployment. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {addWitDirectFinCells} from "../../scripts/lib/candidate-wit-direct-fin-cells.mjs";
import {witFinLoaded} from "../../scripts/lib/candidate-wit-direct-fin-replay.mjs";
const read=n=>readFileSync(new URL("../../docs/evidence/candidate-226b7fe8/"+n+".json",import.meta.url));
test("WIT direct Fin evidence is worth exactly four positions, not extra C or relocation credits",()=>{
	const ledger=JSON.parse(read("ledger")),m=new Map();assert.equal(addWitDirectFinCells(m,ledger,read),4);
	assert.deepEqual([...m.keys()],["ordinary-source","reviewed-ir"].flatMap(r=>["parameter","result"].map(pos=>"wit-wasi/fin/"+r+"/"+pos)));assert.throws(()=>addWitDirectFinCells(m,ledger,read));
});
test("changing the component, a cold result, the original job or the relocated caller voids all four positions",()=>{
	const ledger=JSON.parse(read("ledger")),ref=JSON.parse(read("wit-direct-fin"));
	for(const edit of [
		r=>{r.hosted.job++;}
		, r=>{r.routes["ordinary-source"].packages.wit.component="1".repeat(64);}
		, r=>{r.routes["reviewed-ir"].originals[0].clients["wit-wasi"].rows[1].relocated.results=[];}
		, r=>{r.routes["ordinary-source"].originals[0].clients["wit-wasi"].rows[0].cold.rejections--;}
		, r=>{const a=r.routes["ordinary-source"].originals;a[1]=a[0];}]){
		const r=structuredClone(ref);edit(r);const raw=Buffer.from(canonicalJson(r)),m=new Map();assert.throws(()=>addWitDirectFinCells(m,{...ledger,witDirectFin: {...ledger.witDirectFin,receipt: sha256(raw)}},()=>raw));assert.equal(m.size,0);
		}
});
test("shared-library paths from a previous deployment or duplicate SONAMEs cannot impersonate relocation",()=>{
	const libs={"lib/libhost.so": {},"lib/libcomponent.so": {}},base=["/new/lib/libhost.so","/new/lib/libcomponent.so","/usr/lib/libc.so.6"];
	const run=paths=>witFinLoaded({checks: 14,loadedLibraries: paths},"/new",libs,"/old");
	assert.deepEqual(run(base),{checks: 14});
	for(const bad of [base.slice(1),[...base,"/other/libhost.so"],[...base,"/old/lib/extra.so"],[...base,base[0]]])assert.throws(()=>run(bad));
});
