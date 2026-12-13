import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {hostNullArities,hostNullProjection,hostNullReviewedIr} from "./helpers/host-null-fixture.mjs";
import {relocatedJvmClasspath} from "../scripts/lib/repaired-jvm-recursive-installs.mjs";
import {checkManagedNullCapture,qualifyManagedNullReplay,repairedManagedNullJobs} from "../scripts/lib/repaired-managed-null-inventory.mjs";

const prior=async group=>JSON.parse(await readFile(new URL("../docs/evidence/successor-c601940/"+group+"-host-null-hosted.json",import.meta.url)));
const digest=v=>sha256(canonicalJson(v));
test("relocation keeps the named Maven paths the original Java and Kotlin callers inspect",async()=>{
	const {rows}=await prior("jvm"),paths=rows[0].local.profiles.java.resolved.paths;
	assert.equal(relocatedJvmClasspath(paths),"classes:"+paths.join(":"));assert.equal(relocatedJvmClasspath(),"classes:package.jar:dependencies/*");
	for(const invalid of [[],[paths[0],paths[0]],["../component.jar"],["/tmp/component.jar"],["x/y.jar:bad"],["x/*.jar"]])assert.throws(()=>relocatedJvmClasspath(invalid));
});
for(const group of ["jvm","dotnet"])test(group+" requires two independent compiler roots and the exact nullable fixture and configuration",async()=>{
	const r=await prior(group),review=hostNullReviewedIr(),jvm=group==="jvm";
	await assert.rejects(qualifyManagedNullReplay(r,group,{...repairedManagedNullJobs[group],log:r.log},new Set()));
	for(const row of r.rows){
		const ordinary=row.route==="ordinary";
		const cfg={schemaVersion:1,modules:["HostNullDemo"],hostProjections:[hostNullProjection],targets:{[jvm?"maven":"nuget"]:{name:jvm?"org.leanbridge:host-null-demo":"HostNullDemo.Api",version:"1.0.0"}}};
		if(ordinary)Object.assign(cfg,{exports:review.declarations.map(d=>d.source.declaration),arities:hostNullArities});
		const capture={route:row.route,targets:[jvm?"maven":"nuget"],cache:{policy:"off",directory:null},tree:row.facts.tree,
			binding:row.facts.binding,model:row.facts.model,receipt:row.facts.receipt,runtime:row.runtimeIdentity,
			review:row.embedded.review,config:digest(cfg),author:sha256("unit-author"),output:sha256("unit-output")};
		const roots=new Set();checkManagedNullCapture(capture,group,row,roots);assert.equal(roots.size,2);
		assert.throws(()=>checkManagedNullCapture(capture,group,row,roots));
		for(const delta of [{config:capture.tree},{review:ordinary?digest(review):null},{cache:{policy:"auto",directory:null}},{output:capture.author},{targets:["npm"]}]){
			assert.throws(()=>checkManagedNullCapture({...capture,...delta},group,row,new Set()));
		}
	}
});
