/** @file Authenticate both wasm32 builds, original PHP callers and every installed Node/Chromium arrangement. */
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {bundledBrickMath} from "../../src/backends/php/brick-math.mjs";
import {validateBrickMathInstall} from "../../tests/helpers/brick-math.mjs";
import {readClosedPackageZip} from "../../tests/helpers/closed-package-zip.mjs";
import {phpWasmFinConsumer} from "../../tests/helpers/php-wasm-fin-fixtures.mjs";
import {phpWasmIsolationFlags,phpWasmDriverHashes} from "../../tests/helpers/type-corpus-php-wasm-evidence.mjs";
import {phpWasmDirectScalar} from "../../tests/helpers/php-wasm-fin-direct-fixtures.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
import {checkZendSignatureCapture} from "./repaired-zend-signature-build.mjs";
import {assertTrialNames,readTrialJson} from "./candidate-trial-handoff.mjs";
import {directFinRoutes} from "./candidate-direct-fin.mjs";
import {checkPhpWasmHandoff} from "./candidate-php-wasm-handoff.mjs";
import {openWasmRelease} from "./candidate-php-wasm-installed.mjs";
import {replayDirectFinHostRoute} from "./candidate-direct-fin-host-replay.mjs";
import {directFinPhpApi} from "./candidate-php-direct-fin-replay.mjs";
import {zendDirectFinObserved,zendFinArchives,zendFinBoundary,zendFinBoundarySource,zendFinExports,zendFinOriginal,zendFinSettings,zendFinSources,zendFinTrees,zendFinTuples,zendFinRequest,repairedZendFinSources} from "./candidate-zend-direct-fin.mjs";

const host="php-wasm",hash=x=>sha256(canonicalJson(x)),id=b=>({bytes: Buffer.byteLength(b),sha256: sha256(b)}),hex=h=>assert.match(h,/^[0-9a-f]{64}$/u);
const subset=(obj,p)=>Object.fromEntries(Object.entries(obj).filter(([k])=>k.startsWith(p)).map(([k,v])=>[k.slice(p.length),v]));
export const zendDirectVerifier="9d6353981cf7f13f8c6c0a55722f697bdbcf15de";
export const zendDirectSpec={
	groups: directFinRoutes
	, verifier: zendDirectVerifier
	, workflow: "candidate-zend-direct-fin.yml"
	, tag: "ci/vo1224-zend-direct-fin/"
	, title: "Install both wasm32 PHP Fin releases in Node and Chromium"
	, start: "clean Zend WASM build and installed Fin callers"
	, finish: "Verified Zend WASM Fin routes: "
	, steps: [
		"Check out verifier"
		, "Check out the immutable candidate"
		, "Check immutable scalar Fin inputs and install the native tools"
		, "Install the locked PHP-Wasm SDK and Chromium"
		, "Restore the authenticated shared runtime if its upload is available"
		, "Run both clean builds and both public clients through wasm32 PHP"
		, ...directFinRoutes.map(r=>"Retain "+r+" PHP-Wasm packages and both original installations")]
	, uploads: Object.fromEntries(directFinRoutes.map(r=>[r,["zend-direct-fin-"+r+"-"+corpusCandidate+"-",128]]))
};
/**
 * Read the original Zend Fin author inputs.
 *
 * @param group - Package group under review.
 * @param blob - Read a pinned file from the producer revision.
 */
function inputs(group,blob)
{
	assert.equal(sha256(blob(corpusCandidate,phpWasmDirectScalar.consumer)),zendFinOriginal);
	assert.equal(sha256(blob(zendDirectVerifier,"tests/fixtures/candidate-direct-fin/bounds-php-wasm.php")),zendFinBoundary);
	assert.match(group.tools.node,/^v22\./u);for(const k of ["lock","nodeSha","chromium","runtime"])hex(group.tools[k]);
}
/**
 * Recover the pinned Zend source files.
 *
 * @param blob - Read a pinned file from the producer revision.
 */
function sources(blob)
{
	const fixture=blob(corpusCandidate,phpWasmDirectScalar.consumer),b=blob(zendDirectVerifier,"tests/fixtures/candidate-direct-fin/bounds-php-wasm.php");
	const modes=f=>Object.fromEntries(["weak","strict"].map(m=>[m,f(m)]));return {original: modes(m=>phpWasmFinConsumer(fixture.toString(),m)),boundary: modes(m=>zendFinBoundarySource(b,m))};
}
const request=zendFinRequest;
/**
 * Inspect the Zend packages and their installed runtime.
 *
 * @param handoffData - Zend release, build receipt and original author inputs.
 * @param handoffData.dir - Working directory for the selected host.
 * @param handoffData.handoff - Release handoff for the downstream application.
 * @param handoffData.receipt - Authenticated package receipt.
 * @param handoffData.modelBytes - Original serialized binding model.
 * @param handoffData.release - Release identity from the producer.
 * @param handoffData.group - Package group under review.
 * @param handoffData.packageSet - Package set for this route.
 * @param options - Configuration for this trial.
 */
export async function openZendPackages({dir,handoff,receipt,modelBytes,release,group,packageSet},options)
{
	const set=packageSet??(await readTrialJson(join(dir,"records/original.json"))).phpWasm.packageSet,model=JSON.parse(modelBytes);
	const {packages: rows}=receipt,coordinates=Object.fromEntries(rows.map(p=>[p.role,{name: p.name,version: p.version}]));
	assert.deepEqual([model.profile,model.pointerBits,model.byteOrder],["php-wasm-copied-v1",32,"little"]);
	checkPhpWasmHandoff(model,set,rows);assert.deepEqual(set.npmSettings,options.settings.npm);assert.deepEqual(set.composerSettings,options.settings.composer);
	const {modelRaw,manifest,runtime,libs}=await openWasmRelease(handoff,{packages: rows,modelSha256: release.model,bindingIrSha256: release.binding},set);assert.deepEqual(modelRaw,modelBytes);
	assert.equal(group.tools.runtime,hash(runtime));const locks={},archives={},names={};
	let declarations;
	for(const p of rows)
	{
		const [a]=p.artifacts,bytes=await readFile(join(handoff,a.path));archives[p.role]=a.sha256;names[p.role]=p.name;
		locks[p.role]=p.role==="api"?createHash("sha1").update(bytes).digest("hex"):"sha512-"+createHash("sha512").update(bytes).digest("base64");
		if(p.role==="api")declarations=options.declarations(readClosedPackageZip(bytes).get("src/Api.php").toString(),model);
	}
	const file=(k,p)=>set.files[k+"/"+p],comp="component/package/compiled",embedded="component/package/php";
	for(const p of ["src/Api.php","src/Internal/Native.php"])
	{assert.ok(file("composer",p));assert.deepEqual(file(comp,p),file("composer",p));}
	for(const [k,v] of Object.entries(bundledBrickMath()))assert.deepEqual(file(embedded,k),id(v),k);
	return {packages: {zend: {archives,coordinates,locks,declarations,api: file("composer","src/Api.php").sha256,component: set.componentIdentity,loader: set.loaderIdentity,runtime: set.runtimeIdentity,libs,fileSet: hash(set.files),drivers: phpWasmDriverHashes,tools: group.tools}}
		, replayContext: {set,manifest,runtime,sources: options.sources,request: options.request,names}};
}
/**
 * Open the selected Zend Fin handoff.
 *
 * @param args - Arguments for the selected operation.
 */
function open(args)
{
	assert.equal(JSON.parse(args.modelBytes).schemaVersion,args.route==="reviewed-ir"?3:2);
	return openZendPackages({...args,dir: join(args.root,"first")},{settings: zendFinSettings[host],declarations: directFinPhpApi,sources: sources(args.blob),request});
}
/**
 * Check the library deployment across Zend execution phases.
 *
 * @param x - Observed downstream execution record.
 * @param libs - Expected deployed libraries.
 * @param deployment - Deployment settings for the downstream application.
 */
export function zendFinPhases(x,libs,deployment)
{
	const names=Object.keys(libs).sort();assert.deepEqual(x.phases.map(p=>[p.stage,[...p.libraries].sort()]),["ready","autoload","invalid","complete"].map(s=>[s,s==="complete"||x.loading==="startup"?names:[]]));
	if(x.realm==="chromium")
	{
		for(const req of x.requests)assert.deepEqual({bytes: req.bytes,sha256: req.sha256},deployment[req.path]);
		for(const f of ["browser.mjs","driver.mjs","bundled/consumer.mjs","node_modules/php-wasm/PhpWeb.mjs","request-embedded.json",x.mode+".php"])assert.ok(x.requests.some(v=>v.path===f),f);
		assert.ok(x.requests.some(v=>v.path.startsWith("node_modules/php-wasm/")&&v.path.endsWith(".wasm")));
		for(const v of Object.values(libs))assert.equal(x.requests.filter(r=>r.sha256===v.sha256).length,1);
	}
}
/**
 * Validate a Zend Fin trial against its release.
 *
 * @param t - Recorded trial or its toolchain metadata.
 * @param route - Ordinary Lean source or reviewed binding route.
 * @param pass - First or second isolated build.
 * @param release - Release identity from the producer.
 * @param packages - Packages supplied to the installed application.
 */
export function zendDirectFinTrial(t,route,pass,release,packages)
{
	assert.deepEqual([t.route,t.pass,t.release,Object.keys(t.clients)],[route,pass,release,[host]]);const cl=t.clients[host];assert.deepEqual(cl.archives,packages.zend.archives);
	assert.notEqual(cl.rows[0].record,cl.rows[1].record);return {original: hash(t),semantic: hash({release,observations: {[host]: zendDirectFinObserved(host,cl)}})};
}
/**
 * Verify the installed Zend deployment for a single execution.
 *
 * @param e - Installed PHP-Wasm files, tool versions and isolation observations.
 * @param id0 - Client identifier used to look up the original sources.
 * @param p - Installed package to verify.
 * @param ctx - Verification context for this author route.
 */
export function checkInstalledZendDeployment(e,id0,p,ctx)
{
	const {set,manifest,runtime,sources,names}=ctx,d=e.deployment;
	for(const k of phpWasmIsolationFlags)assert.equal(e[k],true,k);
	assert.deepEqual([e.packageSet,e.component,e.runtime],[set,manifest,runtime]);assert.deepEqual([e.nodeVersion,e.nodeSha256,e.browserSha256],[p.tools.node,p.tools.nodeSha,p.tools.chromium]);
	assert.match(e.browserVersion,/^\d+\.\d+\.\d+\.\d+$/u);assert.equal(e.host.version,"0.1.0");
	// Same upstream 0.1.0 host, independently installed and pinned by the candidate collections receipt.
	assert.equal(hash(e.host),"b4e9eafb842dbadce4c79b7b2c97206cada81dfd1e85edfe974380ced45ee64e");assert.deepEqual(subset(d,"node_modules/php-wasm/"),e.host.files);
	for(const a of set.archives)assert.deepEqual(subset(d,(a.role==="api"?"vendor/":"node_modules/")+a.name+"/"),subset(set.files,a.directory+"/"));
	const bundled=Object.entries(d).filter(([k])=>k.startsWith("bundled/assets/")&&k.endsWith(".so")).map(([,v])=>v.sha256).sort();assert.deepEqual(bundled,Object.values(p.libs).map(v=>v.sha256).sort());
	const {npm,composer}=e;assert.equal(npm.lockSha256,sha256(npm.lockText));assert.deepEqual(npm.lock,JSON.parse(npm.lockText));assert.deepEqual(d["package-lock.json"],id(npm.lockText));assert.deepEqual(d["package.json"],id(canonicalJson(npm.manifest)));
	const prefix="node_modules/";assert.deepEqual(Object.keys(npm.lock.packages).sort(),["",prefix+"php-wasm",prefix+names.component,prefix+names.runtime].sort());
	for(const k of ["runtime","component"])
	{const v=npm.lock.packages[prefix+names[k]];assert.deepEqual([v.version,v.integrity],[p.coordinates[k].version,p.locks[k]]);}
	assert.equal(npm.lock.packages[prefix+"php-wasm"].version,"0.1.0");assert.equal(npm.lock.packages[prefix+"php-wasm"].integrity,"sha512-Ksz6QjGH0ZWOy6Jg2zhFuJ+cCYbM+KA4PZp4cEwqF/6zj461QVun7nyckREUgSJVeORya5wwYFd4K8n+IQKLEw==");
	assert.deepEqual(npm.manifest.dependencies,{"php-wasm": "file:./feed/host.tgz",[names.component]: "file:./feed/component.tgz",[names.runtime]: "file:./feed/runtime.tgz"});
	for(const [k,f] of [["lock","composer.lock"],["installed","vendor/composer/installed.json"]])
	{const txt=composer[k+"Text"];assert.deepEqual(composer[k],JSON.parse(txt));assert.deepEqual(d[f],id(txt));assert.equal(composer[k+"Sha256"],sha256(txt));}
	validateBrickMathInstall(composer,d);assert.deepEqual(composer.manifest.require,{[names.api]: "1.0.0"});assert.deepEqual(d["composer.json"],id(canonicalJson(composer.manifest)));
	for(const pkgs of [composer.lock.packages,composer.installed.packages])
	{assert.deepEqual(pkgs.map(a=>a.name).sort(),["brick/math",names.api]);assert.equal(pkgs.find(a=>a.name===names.api).dist.shasum,p.locks.api);}
	const drivers=p.drivers;assert.equal(e.driverSha256,drivers["driver.mjs"]);for(const [k,h] of Object.entries(drivers))assert.equal(d[k].sha256,h);
	for(const [k,src] of Object.entries(sources[id0]))
	{assert.equal(e.consumerSources[k],sha256(src));assert.deepEqual(d[k+".php"],id(src));}
	for(const k of ["embedded","composer"])
	{const input=ctx.request(k);assert.equal(e.requests[k],sha256(input));assert.deepEqual(d["request-"+k+".json"],id(input));}
	for(const x of e.executions)zendFinPhases(x,p.libs,d);
}
/**
 * Compare recorded Zend calls with the deployed packages.
 *
 * @param t - Recorded trial or its toolchain metadata.
 * @param packages - Packages supplied to the installed application.
 * @param dir - Working directory for the selected host.
 * @param ctx - Verification context for this author route.
 */
export async function checkZendRecords(t,packages,dir,ctx)
{
	const records=join(dir,"records");await assertTrialNames(records,["original.json","boundary.json"]);
	assert.deepEqual(t.clients[host].rows.map(row=>row.id),["original","boundary"]);
	for(const row of t.clients[host].rows)
	{
		const r=await readTrialJson(join(records,row.id+".json"));assert.equal(hash(r),row.record);const e=r.phpWasm;checkInstalledZendDeployment(e,row.id,packages.zend,ctx);
		assert.deepEqual(r.observation,e.executions[0].observation);
		const out=e.executions.map(x=>({at: [x.realm,x.arrangement,x.loading,x.mode].join("/"),observation: x.observation})).sort((a,b)=>a.at.localeCompare(b.at));assert.deepEqual(out,row.executions);
		assert.deepEqual(out.map(x=>x.at),zendFinTuples);
	}
}
/**
 * Inspect a Zend Fin trial and its public application results.
 *
 * @param t - Recorded trial or its toolchain metadata.
 * @param route - Ordinary Lean source or reviewed binding route.
 * @param pass - First or second isolated build.
 * @param release - Release identity from the producer.
 * @param options - Verified Zend packages for this trial.
 * @param options.packages - Packages supplied to the installed application.
 * @param dir - Working directory for the selected host.
 * @param ctx - Verification context for this author route.
 */
async function trial(t,route,pass,release,{packages},dir,ctx)
{
	const normalized=zendDirectFinTrial(t,route,pass,release,packages);
	await checkZendRecords(t,packages,dir,ctx);return normalized;
}
/**
 * Replay a Zend direct Fin author route.
 *
 * @param root - Root directory for this isolated replay.
 * @param route - Ordinary Lean source or reviewed binding route.
 * @param origin - Verified producer and upload identities.
 * @param blob - Read a pinned file from the producer revision.
 * @param repair - Select the repaired product instead of the original control.
 */
export async function replayZendDirectRoute(root,route,origin,blob,repair=null)
{
	const config=r=>({schemaVersion: 1,modules: ["NativeFin"],targets: zendFinSettings,...r==="ordinary-source"?{exports: zendFinExports}:{}});
	const sources=repair?repairedZendFinSources((await readTrialJson(join(root,"group.json"))).sources):zendFinSources;
	return replayDirectFinHostRoute(root,route,origin,blob,{
		verifier: repair?.verifier??zendDirectVerifier
		, sources
		, trees: zendFinTrees
		, settings: zendFinSettings
		, bounds: {[host]: zendFinBoundary}
		, extraEntries: ["records"]
		, inputs
		, archives: zendFinArchives
		, config
		, open
		, trial
		,
		...repair?{product: workshopPackageProduct,checkCapture: (c,{route,pass,release,model,receipt})=>checkZendSignatureCapture(c,{suite: "direct-fin",route,pass,tree: release.sourceTree,config: hash(config(route)),review: model.sourceIdentity.reviewedBindingIr?.sourceSha256??null,model,receipt,roots: repair.roots})}:{}});
}
