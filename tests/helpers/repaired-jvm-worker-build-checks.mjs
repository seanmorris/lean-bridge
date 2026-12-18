/** @file JVM observations must come from the real installed CLI, not just two copies of the same output. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdtemp,mkdir,writeFile,readFile,rm,realpath} from "node:fs/promises";
import {join} from "node:path";
import {tmpdir} from "node:os";
import test from "node:test";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {checkJvmWorkerBuilds,jvmWorkerBuildTrees} from "../../scripts/lib/repaired-jvm-worker-builds.mjs";
test("only six independently located, cache-off CLI invocations with the original public IRs qualify",()=>{
	const packs=Object.fromEntries(Object.entries(jvmWorkerBuildTrees).map(([r,tree])=>[r,{tree,receipt: sha256(r+"receipt"),ir: r==="peer"?"2728a79d1abd7923e329b3f2019567fb8df8a97a48b4a9be2e7769f54ac31d0f":"f70443c3e441061b598d3f5c41b1c202621298c31bf5eee347f1044151bcc9c9"}]));
	const trials=["first","second"].map(pass=>({pass,facts: {packs},builds: Object.fromEntries(Object.entries(packs).map(([route,p])=>[route,{route,tree: p.tree,receipt: p.receipt,cache: {policy: "off",directory: null},targets: ["maven"],author: sha256(pass+route+"src"),output: sha256(pass+route+"out")}]))}));
	checkJvmWorkerBuilds(trials);
	for(const edit of [v=>{v[1].builds.ordinary.output=v[0].builds.peer.author;},v=>{delete v[1].builds.reviewed;},v=>{v[0].builds.peer.cache.policy="use";},v=>{v[0].facts.packs.reviewed.ir=sha256("unreviewed");}])
	{
		const bad=structuredClone(trials);edit(bad);assert.throws(()=>checkJvmWorkerBuilds(bad));
	}
});
test("the observer reads the successful CLI response without changing arguments, return values or failure propagation",async t=>{
	const root=await realpath(await mkdtemp(join(tmpdir(),"jvm-cli-observer-")));t.after(()=>rm(root,{recursive: true}));
	for(const dir of ["tests/helpers","author-reviewed","reviewed","observed"])await mkdir(join(root,dir),{recursive: true});
	const receipt=canonicalJson({source: {treeSha256: jvmWorkerBuildTrees.reviewed}});await writeFile(join(root,"reviewed/package-set-receipt.json"),receipt);
	const cli=join(root,"tools/node_modules/.bin/lean-bridge"),project=join(root,"author-reviewed"),output=join(root,"reviewed");
	const args=[cli,"build","--project",project,"--target","maven","--output",output,"--json","--progress","none"];
	const result={cache: {policy: "off",directory: null},selection: {targets: ["maven"]},project,exitCode: 0,status: "ok"};
	const mock='import assert from "node:assert/strict";export const runNativeTool=async(cmd,args)=>{if(cmd==="fail")throw new Error("original error");assert.equal(cmd,process.execPath);assert.deepEqual(args,'+JSON.stringify(args)+');return '+JSON.stringify(JSON.stringify(result))+';};';
	await writeFile(join(root,"tests/helpers/native-effect-consumers.mjs"),mock);
	const caller='import assert from "node:assert/strict";import {runNativeTool} from "./native-effect-consumers.mjs";const args='+JSON.stringify(args)+';assert.equal(await runNativeTool(process.execPath,args),'+JSON.stringify(JSON.stringify(result))+');await assert.rejects(runNativeTool("fail",args),/original error/);';
	await writeFile(join(root,"tests/helpers/jvm-worker-packages.mjs"),caller);
	execFileSync(process.execPath,["--import",new URL("../../scripts/observe-jvm-worker-build.mjs",import.meta.url).href,"tests/helpers/jvm-worker-packages.mjs"],{cwd: root,env: {...process.env,LEAN_BRIDGE_JVM_BUILD_OBSERVATIONS: join(root,"observed")}});
	const b=JSON.parse(await readFile(join(root,"observed/reviewed.json")));assert.deepEqual(b,{route: "reviewed",tree: jvmWorkerBuildTrees.reviewed,receipt: sha256(receipt),cache: result.cache,targets: ["maven"],author: sha256(project),output: sha256(output)});
});
