/** @file Verify native PHP worker coverage and reject recomputed but incomplete evidence. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFileSync} from "node:fs";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import test from "node:test";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "../../scripts/lib/candidate-npm-corpus.mjs";
import {checkPhpWorkerAuthor} from "../../scripts/lib/candidate-php-worker-author.mjs";
import {addPhpWorkerCells,phpWorkerKeys} from "../../scripts/lib/candidate-php-worker-cells.mjs";
import {beforeInstalledReleaseSource} from "./installed-release-source-history.mjs";
const read=f=>readFileSync(new URL("../../docs/evidence/candidate-226b7fe8/"+f+".json",import.meta.url)),ledger=JSON.parse(read("ledger"));
test("twenty distinct native PHP cells; fields, sync iterators, independently installed peers and PHP-Wasm stay out",()=>{
	const want=["ordinary-source","reviewed-ir"].flatMap(route=>[
		...["parameter","result","callback-parameter","callback-result"].map(p=>"php-native/host-object/"+route+"/"+p)
		, ...["io","eio","declared-error","task","cancellation","async-iterator"].map(s=>"php-native/"+s+"/"+route+"/signature")]);
	const m=new Map();assert.equal(addPhpWorkerCells(m,ledger,read),20);assert.deepEqual([...m.keys()].sort(),want.sort());
	const collision=new Map([[want.at(-1),"prior"]]);assert.throws(()=>addPhpWorkerCells(collision,ledger,read));assert.equal(collision.size,1);
});
test("PHP worker replay authenticates the repaired launcher and leaves unknown edits untouched",()=>{
	const path="tests/helpers/native-effect-consumers.mjs";
	const bytes=readFileSync(new URL("../../"+path,import.meta.url));
	const repaired="3c79dfe14dcb9463f933d96392f743cd694376e1bfe91074255345490c523285";
	assert.equal(sha256(beforeInstalledReleaseSource(path,bytes,repaired)),repaired);
	const edited=Buffer.concat([bytes,Buffer.from("\n")]);
	assert.equal(beforeInstalledReleaseSource(path,edited,repaired),edited);
});
test("a fabricated comparison cannot replace a missing observation, different library, or duplicate upload",()=>{
	for(const mutate of [
		x=>{x.trials.pop();}
		, x=>{x.pins["tests/helpers/php-host-task-installed.mjs"]=sha256(readFileSync("tests/helpers/php-host-task-installed.mjs"));}
		, x=>{x.pins["tests/helpers/native-effect-consumers.mjs"]=sha256(readFileSync("tests/helpers/native-effect-consumers.mjs"));}
		, x=>{x.pins["tests/helpers/native-host-import-check.mjs"]=sha256(readFileSync("tests/helpers/native-host-import-check.mjs"));}
		, x=>{x.hosted.uploads["second-reviewed"].upload=x.hosted.uploads["first-reviewed"].upload;}
		, x=>{for(const t of x.trials)delete t.packs.ordinary.libraries["liblb_php_host_"+t.packs.ordinary.component+".so"];}
		, x=>{for(const t of x.trials)t.packs.ordinary.sites.checked.errors=[];}
		, x=>{for(const t of x.trials)t.runs.reviewed.relocated.livePhpReferences=1;}]){
		const x=JSON.parse(read("php-workers"));mutate(x);const c={...x};for(const k of ["scope","hosted","comparison","log"])delete c[k];x.comparison=sha256(canonicalJson(c));
		assert.throws(()=>phpWorkerKeys(x));const b=Buffer.from(canonicalJson(x)),m=new Map();
		assert.throws(()=>addPhpWorkerCells(m,{...ledger,phpWorkers: {...ledger.phpWorkers,sha256: sha256(b),comparison: x.comparison}},()=>b));assert.equal(m.size,0);
		}
});
const root=process.env.LEAN_BRIDGE_PHP_WORKER_HANDOFF,cwd=process.env.LEAN_BRIDGE_PHP_WORKER_INPUT;
if(root&&cwd)test("both PHP author configurations reconstruct without Lean; a substituted binding or host manifest does not",async()=>{
	const {inspectLeanProject}=await import(pathToFileURL(join(cwd,"src/analyze/lean-project.mjs"))),get=f=>execFileSync("git",["show",corpusCandidate+":"+f],{cwd});
	for(const route of ["ordinary","reviewed"])
	{
		const dir=join(root,"../..",route,"handoff"),e=JSON.parse(readFileSync(join(dir,"host-export-evidence.json"))),b=readFileSync(join(dir,"binding-ir.json"));
		assert.equal(await checkPhpWorkerAuthor(route,b,e,get,inspectLeanProject),e.sourceTreeSha256);
		await assert.rejects(checkPhpWorkerAuthor(route,b,{...e,hostImportsSourceSha256: "b".repeat(64)},get,inspectLeanProject));
		if(route==="reviewed")await assert.rejects(checkPhpWorkerAuthor(route,Buffer.concat([b,Buffer.from("\n")]),e,get,inspectLeanProject));
	}
});
