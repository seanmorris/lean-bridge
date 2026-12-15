/** @file Check an independently supplied historical review and the native PHP package-set return format. */
import assert from "node:assert/strict";
import {mkdir,mkdtemp,readFile,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import test from "node:test";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {checkPhpWorkerBuilds,observePhpWorkerBuild,phpWorkerFrozenReview,repairedPhpWorkerFixture} from "../../scripts/lib/repaired-php-worker-builds.mjs";
const raw=await readFile(new URL("../../docs/evidence/candidate-226b7fe8/php-workers.json",import.meta.url)),old=JSON.parse(raw);
const review=await readFile(new URL("../../docs/evidence/package-repair-f3376a0/php-worker-review.json",import.meta.url));assert.equal(sha256(review),phpWorkerFrozenReview);
test("the exact original worker test keeps its public PHP client and never seeds the review from this build",async()=>{
	const original=await readFile(new URL("php-host-task-installed.mjs",import.meta.url)),fixture=repairedPhpWorkerFixture(original,process.cwd());
	assert.ok(!fixture.includes("else review=ir;"));assert.ok(fixture.includes("assert.equal(ir,frozen);review=frozen;"));
	assert.ok(fixture.includes('copyFile(join(fixture,"installed.php")'));await assert.rejects(async()=>repairedPhpWorkerFixture(original.subarray(1),process.cwd()));
});
test("the compiler call observer checks the native host manifest, emitted artifacts and original reviewed input",async()=>{
	const prior=process.env.LEAN_BRIDGE_PHP_WORKER_CAPTURES,root=await mkdtemp(join(tmpdir(),"php-worker-observer-"));
	try
{
		process.env.LEAN_BRIDGE_PHP_WORKER_CAPTURES=root;const captures=[];
		for(const t of old.trials)
{
			const folder=join(root,t.pass),builds=[];await mkdir(folder);process.env.LEAN_BRIDGE_PHP_WORKER_CAPTURES=folder;
			for(const route of ["ordinary","reviewed"])
{
				const p=t.packs[route],project=join(folder,route+"-source"),output=join(folder,route+"-release");await mkdir(project);await mkdir(output);
				const cfg=route==="reviewed"?{}:{exports: ["Workshop.relay"]};await writeFile(join(project,"lean-bridge.exports.json"),canonicalJson(cfg));
				if(route==="reviewed")await writeFile(join(project,"workshop.binding-ir.json"),review);
				const pkg={runtimeIdentity: p.runtime,artifacts: [p.archive]},binding=sha256("semantic binding"),receipt={profiles: [{bindingIrSha256: binding}],packages: [pkg],source: {treeSha256: p.tree}};
				await writeFile(join(output,"package-set-receipt.json"),canonicalJson(receipt));await writeFile(join(output,"binding-ir.json"),review);
				await writeFile(join(output,"host-export-evidence.json"),canonicalJson({sourceTreeSha256: p.tree,reviewedSourceSha256: route==="reviewed"?p.review:null,selection: {phpNativeTaskObjects: true}}));
				const options={projectRoot: project,outputRoot: output,targets: ["php-native"]},result={targets: options.targets,project,output,profile: "native-php-host-task-v1",packages: [pkg],bindingIrSha256: binding,nativeRuntimeIdentity: p.runtime};
				const build=async o=>{assert.deepEqual(o,{...options,cache: {policy: "off",directory: null}});return result;};
				await assert.rejects(observePhpWorkerBuild(async()=>({...result,packages: []}),route,options));
				assert.equal(await observePhpWorkerBuild(build,route,options),result);
				builds.push(JSON.parse(await readFile(join(folder,route+".json"))));
				if(route==="reviewed")
{await writeFile(join(project,"workshop.binding-ir.json"),"changed");await assert.rejects(observePhpWorkerBuild(build,route,options));}
}captures.push({pass: t.pass,builds});
}
		const trials=structuredClone(old.trials);for(const [i,p] of captures.entries())for(const b of p.builds)trials[i].packs[b.route].receipt=b.receipt;
		checkPhpWorkerBuilds(captures,trials);
		for(const mutate of [c=>{c[1].builds.pop();},c=>{c[1].builds[0].author=c[0].builds[1].output;},c=>{c[0].builds[1].cache.policy="use";},c=>{c[1].builds[0].archive=c[1].builds[1].archive;}])
{
			const c=structuredClone(captures);mutate(c);assert.throws(()=>checkPhpWorkerBuilds(c,trials));
}
}finally
{if(prior===undefined)delete process.env.LEAN_BRIDGE_PHP_WORKER_CAPTURES;else process.env.LEAN_BRIDGE_PHP_WORKER_CAPTURES=prior;await rm(root,{recursive: true});}
});
