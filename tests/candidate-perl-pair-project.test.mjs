import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFileSync} from "node:fs";
import {mkdtemp,readFile,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {fileURLToPath} from "node:url";
import test from "node:test";
import {inspectLeanProject} from "../src/analyze/lean-project.mjs";
import {canonicalJson} from "../src/capsule/node.mjs";
import {perlPairHistory,perlPairReview,perlPairTrees,stagePerlPairProject} from "../scripts/lib/candidate-perl-pair-project.mjs";

const root=fileURLToPath(new URL("../",import.meta.url)),review=readFileSync(new URL("./fixtures/candidate-perl-pair/Gauge.binding-ir.json",import.meta.url));
const read=path=>execFileSync("git",["-C",root,"show","HEAD:"+path]);
test("Perl Gauge and Inspector reproduce the historical ordinary, independently supplied reviewed and peer source trees",async t=>{
	const dir=await mkdtemp(join(tmpdir(),"lb-perl-pair-authors-"));t.after(()=>rm(dir,{recursive:true,force:true}));
	for(const [route,expected] of Object.entries(perlPairTrees)){
		const p=await stagePerlPairProject(join(dir,route),route,read,route==="reviewed-ir"?perlPairReview(review):undefined);
		assert.equal((await inspectLeanProject(p)).sourceTreeSha256,expected);
		const cfg=JSON.parse(await readFile(join(p,"lean-bridge.exports.json")));assert.equal(Object.hasOwn(cfg,"exports"),route!=="reviewed-ir");
	}
	const ir=JSON.parse(review);const fields=ir.types.find(t=>t.id==="lean:Gauge.Pair").fields;[fields[0],fields[3]]=[fields[3],fields[0]];
	await assert.rejects(stagePerlPairProject(join(dir,"swapped"),"reviewed-ir",read,ir));
	await assert.rejects(stagePerlPairProject(join(dir,"missing"),"reviewed-ir",read));
	await assert.rejects(stagePerlPairProject(join(dir,"mixed"),"ordinary-source",read,perlPairReview(review)));
});
test("Perl history binds both callers, all four ABIs, both install modes and the same peer runtime, without granting new credit",()=>{
	const result=perlPairHistory(read);assert.equal(Object.keys(result).length,3);
	for(const change of ["lost ABI","wrong error","wrong source"]){
		assert.throws(()=>perlPairHistory(p=>{
			const bytes=read(p);if(!p.endsWith("/reviewed.execution.json"))return bytes;
			const e=JSON.parse(bytes);
			if(change==="lost ABI")e.clients[1]=e.clients[0];
			else if(change==="wrong error")e.clients[0].recovered=e.clients[0].stdout;
			else e.sourceSha256=e.failureClientSha256;
			return Buffer.from(canonicalJson(e));
		}),undefined,change);
	}
});
