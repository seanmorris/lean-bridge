/** @file Observe the six installed CLI builds and supply the reviewed author's independent input. */
import assert from "node:assert/strict";
import {readFile,realpath,writeFile} from "node:fs/promises";
import {dirname,join,resolve} from "node:path";
import {fileURLToPath,pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
export const zendWorkerFrozenReview="a42191ffd91ff49ef58d2ecc3b2a4da37631963ec20a16833b9e2da2c4c5477c";
export const zendWorkerReviewPath=fileURLToPath(new URL("../../docs/evidence/package-repair-f3376a0/zend-worker-review.json",import.meta.url));
const cliPin="555ec05d847fe4b56889b5f6356ff44dc5059fe8aa70e7572faa92a9bbb86b20",roles=["peer","ordinary","reviewed"];
/**
 * Read the original Zend worker control.
 */
export async function zendWorkerControl()
{
	const raw=await readFile(new URL("../../docs/evidence/candidate-226b7fe8/zend-workers.json",import.meta.url));
	assert.equal(sha256(raw),"e3c9b8ac504aaabb75957859a63838693cb14b109683506cd91ea50a59519043");
	const old=JSON.parse(raw),review=await readFile(zendWorkerReviewPath);
	assert.equal(sha256(review),zendWorkerFrozenReview);assert.equal(old.archives.reviewed.review,zendWorkerFrozenReview);
	assert.equal(review.toString(),canonicalJson(JSON.parse(review)));return {old,review: JSON.parse(review)};
}
/**
 * Prepare the repaired Zend worker project.
 *
 * @param original - Original application or control.
 * @param project - Source project for the selected author route.
 */
export function repairedZendWorkerFixture(original,project)
{
	assert.equal(sha256(original),"ffecc53684ba679fe014845b007c7a272951c537f435f3c0b44c8dc76929ea25");
	const base=join(project,"tests/helpers"),replace=(s,a,b)=>{assert.equal(s.split(a).length,2);return s.replace(a,b);};
	let s=original.toString().replace(/from "([^"]+)";/gu,(m,id)=>id.startsWith(".")?"from "+JSON.stringify(pathToFileURL(resolve(base,id)).href)+";":m);
	s=replace(s,"const {project,configPath,cfg}=await","let {project,configPath,cfg}=await");
	s=replace(s,"const reviewedApi=structuredClone(ordinary.ir);",`const {review:reviewedApi}=await zendWorkerControl();assert.deepEqual(ordinary.ir,reviewedApi);
		await rm(project,{recursive:true});const fresh=join(root,"reviewed-src");await mkdir(fresh);
		({project,configPath,cfg}=await prepareZendAuthorProject(fresh,"workshop",true,immediate,records));`);
	s=replace(s,'await run(process.execPath,[cli,"build","--project",project,"--target","php-wasm","--output",out,"--json","--progress","none"]);','const invocation=await run(process.execPath,[cli,"build","--project",project,"--target","php-wasm","--output",out,"--json","--progress","none"]);await observeZendWorkerBuild(invocation.stdout,{cli,cliPkg,project,out,route});');
	return 'import {zendWorkerControl,observeZendWorkerBuild} from '+JSON.stringify(import.meta.url)+';\n'+s;
}
/**
 * Record the Zend worker build and CLI identity.
 *
 * @param stdout - Captured compiler output.
 * @param options - CLI installation and author project paths.
 * @param options.cli - Compiler command used for this build.
 * @param options.cliPkg - Identity of the installed compiler package.
 * @param options.project - Source project for the selected author route.
 * @param options.out - Destination for the verified release packages.
 * @param options.route - Ordinary Lean source or reviewed binding route.
 */
export async function observeZendWorkerBuild(stdout,{cli,cliPkg,project,out,route})
{
	assert.ok(roles.includes(route));const v=JSON.parse(stdout),b=v.result,author=await realpath(project),output=await realpath(out);
	const installed=join(dirname(dirname(cli)),"lean-bridge");assert.equal(await realpath(cli),join(installed,"scripts/lean-bridge.mjs"));
	assert.equal(sha256(await readFile(cli)),cliPin);
	const inv=await readFile(join(installed,"cli-package-inventory.json")),meta=JSON.parse(inv);
	assert.equal(meta.javascriptTaskInputsIncluded,true);assert.equal(sha256(inv),cliPkg.report.inventorySha256);
	const raw=await readFile(join(out,"package-set-receipt.json")),receipt=JSON.parse(raw);
	assert.deepEqual([v.status,v.exitCode,v.project,v.cache,v.selection.targets],["ok",0,author,{policy: "off",directory: null},["php-wasm"]]);
	const child=JSON.parse(await readFile(join(out,"packages/php-wasm/package-set-receipt.json")));
	assert.deepEqual([b.output,b.targets,b.source],[output,["php-wasm"],receipt.source]);
	// The compiler returns runtime then component then API. Its receipt writer sorts
	// coordinates (including the API's dependencies) before persisting the same graph.
	assert.deepEqual(child.packages.map(p=>p.role),["api","component","runtime"]);
	const [api,component,runtime]=child.packages,ref=({ecosystem,name,version})=>({ecosystem,name,version});
	assert.deepEqual([api.requires,component.requires,runtime.requires],[[ref(component),ref(runtime)],[ref(runtime)],[]]);
	assert.deepEqual(b.packages,[runtime,component,{...api,requires: [ref(runtime),ref(component)]}]);
	assert.deepEqual(receipt.packages,child.packages.map(p=>({...p,artifacts: p.artifacts.map(a=>({...a,path: "packages/php-wasm/"+a.path}))})));
	assert.deepEqual(receipt.profiles,[{id: "php-wasm-threaded-task-v1",bindingIrSha256: b.bindingIrSha256,runtimeIdentity: b.runtimeIdentity}]);
	assert.equal(b.profile,receipt.profiles[0].id);assert.equal(b.reviewedSourceSha256,route==="reviewed"?zendWorkerFrozenReview:null);
	const cfg=JSON.parse(await readFile(join(project,"lean-bridge.exports.json")));assert.equal(Object.hasOwn(cfg,"exports"),route!=="reviewed");
	if(route==="reviewed")assert.equal(sha256(await readFile(join(project,"workshop.binding-ir.json"))),zendWorkerFrozenReview);
	const c={
		route
		, author: sha256(author)
		, output: sha256(output)
		, cli: cliPin
		, inventory: sha256(inv)
		, sdk: b.taskInputsSha256
		, cache: v.cache
		, profile: b.profile
		, targets: b.targets
		, tree: receipt.source.treeSha256
		, binding: b.bindingIrSha256
		, review: b.reviewedSourceSha256
		, runtime: b.runtimeIdentity
		, receipt: sha256(raw)
		, packages: receipt.packages.map(p=>({role: p.role,name: p.name,sha256: p.artifacts[0].sha256}))};
	await writeFile(join(process.env.LEAN_BRIDGE_ZEND_WORKER_CAPTURES,route+".json"),canonicalJson(c),{flag: "wx"});
}
/**
 * Match Zend worker captures to their reported trials.
 *
 * @param captures - Build captures from the isolated compiler runs.
 * @param rows - Recorded observations by author route.
 */
export function checkZendWorkerBuilds(captures,rows)
{
	const roots=new Set(),digests=new Set();assert.deepEqual(captures.map(x=>x.pass),["first","second"]);
	for(const {builds} of captures)
	{
		assert.deepEqual(builds.map(x=>x.route),roles);
		for(const b of builds)
		{
			const r=rows[b.route];assert.deepEqual([b.cache,b.profile,b.targets,b.tree,b.receipt,b.packages,b.cli,b.review],
				[{policy: "off",directory: null},"php-wasm-threaded-task-v1",["php-wasm"],r.identity.tree,r.receipt,r.packages,cliPin,b.route==="reviewed"?zendWorkerFrozenReview:null]);
			for(const h of [b.inventory,b.sdk,b.runtime,b.binding,b.author,b.output])assert.match(h,/^[a-f0-9]{64}$/u);
			digests.add(canonicalJson([b.inventory,b.sdk,b.runtime]));
			for(const h of [b.author,b.output])
			{assert.ok(!roots.has(h));roots.add(h);}
		}
	}
	assert.equal(digests.size,1);assert.deepEqual(captures[0].builds.map(b=>b.binding),captures[1].builds.map(b=>b.binding));
}
