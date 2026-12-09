import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {addManagedCheckedCells,managedCheckedKeys} from "../../scripts/lib/candidate-managed-checked-cells.mjs";

const read=k=>readFileSync(new URL("../../docs/evidence/candidate-226b7fe8/"+k+".json",import.meta.url));
const ledger=JSON.parse(read("ledger")),base=JSON.parse(read("managed-callback-subtype"));
test("four installed managed hosts qualify only the observed subtype positions",()=>{
	const cells=new Map();addManagedCheckedCells(cells,ledger,read);
	const keys=[...cells.keys()].filter(k=>k.includes("/subtype/"));
	assert.equal(keys.length,20);assert.equal(keys.filter(k=>k.endsWith("/result")).length,4);
	assert.ok(keys.every(k=>!k.endsWith("/field")&&!k.endsWith("/parameter")));
	assert.ok(!cells.has("java/subtype/ordinary-source/result"));
	const collision=new Map([["dotnet/subtype/reviewed-ir/result",{}]]);
	assert.throws(()=>addManagedCheckedCells(collision,ledger,read));assert.equal(collision.size,1);
});
test("rehashed reports cannot substitute a different JAR, omit the offline install or swap the CLR source",()=>{
	for(const mutate of [row=>row[1].componentSha256=row[0].installedAssemblySha256,row=>row[3].offlineInstall=false,row=>row[0].consumerSha256=row[2].consumerSha256]){
		const r=structuredClone(base);mutate(r.reports.second.reports);r.trials[1].report=sha256(canonicalJson(r.reports.second));
		const {schemaVersion,candidate,verifier,authors,inputs,callers,contract,trials}=r;
		r.comparison=sha256(canonicalJson({schemaVersion,candidate,verifier,authors,inputs,callers,contract,trials}));
		assert.throws(()=>managedCheckedKeys("subtype",r));
	}
});
test("leased Fin returns do not count as bounded host replies, and existing JVM fields aren't counted twice",()=>{
	const r=JSON.parse(read("managed-callback-fin")),keys=managedCheckedKeys("fin",r);
	assert.equal(keys.length,12);assert.equal(keys.filter(k=>k.endsWith("/callback-parameter")).length,8);
	assert.ok(keys.every(k=>!k.endsWith("/callback-result")));assert.equal(keys.filter(k=>k.endsWith("/field")).length,4);
	assert.ok(keys.filter(k=>k.endsWith("/field")).every(k=>/^(dotnet|php-native)\//u.test(k)));
	r.finPositions.bounds.tileDigit=10;assert.throws(()=>managedCheckedKeys("fin",r));
});
