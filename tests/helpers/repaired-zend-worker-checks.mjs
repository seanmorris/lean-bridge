/** @file The frozen review and installed CLI, not a prior comparison alone, identify the two Zend authors. */
import assert from "node:assert/strict";
import {mkdir,mkdtemp,readFile,rm,symlink,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import test from "node:test";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {checkZendWorkerBuilds,observeZendWorkerBuild,repairedZendWorkerFixture,zendWorkerControl,zendWorkerFrozenReview} from "../../scripts/lib/repaired-zend-worker-builds.mjs";
const {old,review}=await zendWorkerControl();
test("the installed Zend CLI still builds and verifies the original applications using a separate reviewed source",async()=>{
	const raw=await readFile(resolve("tests/helpers/php-wasm-zend-packages.mjs")),s=repairedZendWorkerFixture(raw,process.cwd());
	assert.ok(s.includes("const {review:reviewedApi}=await zendWorkerControl()"));assert.ok(!s.includes("reviewedApi=structuredClone(ordinary.ir)"));
	assert.ok(s.includes('run(process.execPath,[cli,"verify"'));assert.ok(s.includes("exercisePhpTaskRelease(out,t,peer"));
	assert.throws(()=>repairedZendWorkerFixture(raw.subarray(1),process.cwd()));
});
test("repaired captures require six fresh roots, real installed CLIs, cache-off output and the frozen input",async()=>{
	const root=await mkdtemp(join(tmpdir(),"zend-build-check-")),prior=process.env.LEAN_BRIDGE_ZEND_WORKER_CAPTURES;
	try
{
		const cliDir=join(root,"author/node_modules"),bin=join(cliDir,".bin"),pkg=join(cliDir,"lean-bridge"),cli=join(bin,"lean-bridge");
		await mkdir(bin,{recursive: true});await mkdir(join(pkg,"scripts"),{recursive: true});
		await writeFile(join(pkg,"scripts/lean-bridge.mjs"),await readFile(resolve("scripts/lean-bridge.mjs")));await symlink("../lean-bridge/scripts/lean-bridge.mjs",cli);
		const inv=canonicalJson({javascriptTaskInputsIncluded: true}),cliPkg={report: {inventorySha256: sha256(inv)}};await writeFile(join(pkg,"cli-package-inventory.json"),inv);
		const captures=[],rows={};
		for(const pass of ["first","second"])
{
			const dest=join(root,pass),builds=[];await mkdir(dest);process.env.LEAN_BRIDGE_ZEND_WORKER_CAPTURES=dest;
			for(const route of ["peer","ordinary","reviewed"])
{
				const {tree,binding,runtime}=old.archives[route],project=join(dest,route+"-author"),out=join(dest,route);
				await mkdir(project);await mkdir(join(out,"packages/php-wasm"),{recursive: true});
				await writeFile(join(project,"lean-bridge.exports.json"),canonicalJson(route==="reviewed"?{}:{exports: ["Workshop.makeBox"]}));
				if(route==="reviewed")await writeFile(join(project,"workshop.binding-ir.json"),canonicalJson(review));
				const profile="php-wasm-threaded-task-v1",source={treeSha256: tree},tags=[{id: profile,bindingIrSha256: binding,runtimeIdentity: runtime}];
				const packs=["api","component","runtime"].map(role=>({name: role,role,version: "1.0.0",ecosystem: role==="api"?"composer":"npm",requires: [],artifacts: [{path: role,sha256: sha256(role)}]}));
				const ref=({ecosystem,name,version})=>({ecosystem,name,version}),[api,component,runtimePkg]=packs;
				component.requires=[ref(runtimePkg)];api.requires=[ref(component),ref(runtimePkg)];
				const cliPacks=[runtimePkg,component,{...api,requires: [ref(runtimePkg),ref(component)]}];
				const child={packages: packs,profiles: tags,source},receipt={...child,packages: packs.map(p=>({...p,artifacts: p.artifacts.map(a=>({...a,path: "packages/php-wasm/"+a.path}))}))};
				await writeFile(join(out,"packages/php-wasm/package-set-receipt.json"),canonicalJson(child));
				await writeFile(join(out,"package-set-receipt.json"),canonicalJson(receipt));
				const result={
					output: out
					, targets: ["php-wasm"]
					, packages: cliPacks
					, source
					, profile
					, runtimeIdentity: runtime
					, bindingIrSha256: binding
					, reviewedSourceSha256: route==="reviewed"?zendWorkerFrozenReview:null
					, taskInputsSha256: sha256("SDK")};
				const v={status: "ok",exitCode: 0,project,cache: {policy: "off",directory: null},selection: {targets: ["php-wasm"]},result},options={cli,cliPkg,project,out,route};
				await assert.rejects(observeZendWorkerBuild(canonicalJson({...v,cache: {policy: "use",directory: null}}),options));
				for(const broken of [
					[runtimePkg,component,{...api,requires: [ref(component)]}]
					, [runtimePkg,runtimePkg,api]
					, [runtimePkg,{...component,artifacts: runtimePkg.artifacts},cliPacks[2]]])
					await assert.rejects(observeZendWorkerBuild(canonicalJson({...v,result: {...result,packages: broken}}),options));
				await observeZendWorkerBuild(canonicalJson(v),options);builds.push(JSON.parse(await readFile(join(dest,route+".json"))));
				rows[route]={identity: {tree},receipt: sha256(canonicalJson(receipt)),packages: packs.map(p=>({name: p.name,role: p.role,sha256: p.artifacts[0].sha256}))};
}captures.push({pass,builds});
}
		checkZendWorkerBuilds(captures,rows);
		for(const change of [
			v=>{v[1].builds.pop();},v=>{v[1].builds[1].author=v[0].builds[1].author;}

			, v=>{v[0].builds[2].review=null;}
			, v=>{v[0].builds[0].packages.pop();}
			, v=>{v[0].builds[2].sdk=sha256("another SDK");}]){
			const v=structuredClone(captures);change(v);assert.throws(()=>checkZendWorkerBuilds(v,rows));
			}
}finally
{if(prior===undefined)delete process.env.LEAN_BRIDGE_ZEND_WORKER_CAPTURES;else process.env.LEAN_BRIDGE_ZEND_WORKER_CAPTURES=prior;await rm(root,{recursive: true});}
});
