/** @file A source-free installed test is evidence for its exact profile, position and author route only. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {addManagedDirectFinCells} from "../../scripts/lib/candidate-managed-direct-fin-cells.mjs";

const read=n=>readFileSync(new URL("../../docs/evidence/candidate-226b7fe8/"+n+".json",import.meta.url));
test("two managed archives per route qualify 12 direct Fin positions across three downstream languages",()=>{
	const ledger=JSON.parse(read("ledger")),exact=new Map(),want=[];
	assert.equal(addManagedDirectFinCells(exact,ledger,read),12);
	for(const route of ["ordinary-source","reviewed-ir"])for(const h of ["java","kotlin","dotnet"])for(const pos of ["parameter","result"])want.push(h+"/fin/"+route+"/"+pos);
	assert.deepEqual([...exact.keys()].sort(),want.sort());assert.throws(()=>addManagedDirectFinCells(exact,ledger,read));assert.equal(exact.size,12);
});
test("reject changed signatures, dependency substitution, skipped clients or duplicated trials before granting any cells",()=>{
	const ledger=JSON.parse(read("ledger")),base=JSON.parse(read("managed-direct-fin"));
	for(const edit of [
		v=>{delete v.originals[0].clients.kotlin;}
		, v=>{v.originals[0].clients.java.observations[0].relocated="java-fin-ok:2022\n";}
		, v=>{v.originals[1]=v.originals[0];}
		, v=>{v.originals[1].clients.dotnet.observations[1].source=v.originals[1].clients.java.observations[1].source;}
		, v=>{delete v.originals[0].clients.kotlin.resolution.resolved["org/jetbrains/kotlin/kotlin-stdlib/2.2.0/kotlin-stdlib-2.2.0.jar"];}
		, v=>{v.originals[0].clients.java.observations[0].closure.receiptSha256="0".repeat(64);}
		, v=>{v.surfaces.clr.methods.Label[2]="System.Int32";}
		, v=>{delete v.surfaces.jvm["org.leanbridge.native_fin.kotlin.Api"].wrap;}
		, v=>{v.packages.nuget.runtime=v.packages.nuget.component;}
		, v=>{v.release.sourceTree=base.routes["reviewed-ir"].release.sourceTree;}
	]){
		const r=structuredClone(base);edit(r.routes["ordinary-source"]);const raw=Buffer.from(canonicalJson(r)),exact=new Map();
		assert.throws(()=>addManagedDirectFinCells(exact,{...ledger,managedDirectFin: {...ledger.managedDirectFin,receipt: sha256(raw)}},()=>raw));assert.equal(exact.size,0);
	}
});
